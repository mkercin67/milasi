// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { setPageBreak, setPageSetup, setSystemBreak } from '../../src/core/commands';
import { createEmptyScore } from '../../src/core/factory';
import { defaultPageSetup } from '../../src/core/pageSetup';
import { layoutScore } from '../../src/layout/layoutScore';

describe('M7d-3: break and page setup commands', () => {
  it('BC1: setSystemBreak sets and clears the flag; setting what is already there returns the same score', () => {
    const score = createEmptyScore({ measures: 4 });
    const id = score.measures[2].id;
    const on = setSystemBreak(id, true).apply(score);
    expect(on.measures[2].systemBreakBefore).toBe(true);
    expect(setSystemBreak(id, true).apply(on)).toBe(on);
    const off = setSystemBreak(id, false).apply(on);
    expect('systemBreakBefore' in off.measures[2]).toBe(false);
    expect(setSystemBreak(id, false).apply(score)).toBe(score);
    expect(setSystemBreak('nope', true).apply(score)).toBe(score);
  });

  it('BC2: setPageBreak sets and clears the flag on its own, independent of the system break', () => {
    const score = createEmptyScore({ measures: 4 });
    const id = score.measures[1].id;
    const on = setPageBreak(id, true).apply(setSystemBreak(id, true).apply(score));
    expect(on.measures[1].pageBreakBefore).toBe(true);
    expect(on.measures[1].systemBreakBefore).toBe(true);
    const off = setPageBreak(id, false).apply(on);
    expect('pageBreakBefore' in off.measures[1]).toBe(false);
    expect(off.measures[1].systemBreakBefore).toBe(true);
  });

  it('BC3: setPageSetup stores a changed setup, removes the field when it equals the defaults, rejects an invalid one', () => {
    const score = createEmptyScore({ measures: 2 });
    const landscape = { ...defaultPageSetup(), paper: 'A5' as const, orientation: 'landscape' as const };
    const stored = setPageSetup(landscape).apply(score);
    expect(stored.pageSetup).toEqual(landscape);
    const back = setPageSetup(defaultPageSetup()).apply(stored);
    expect(back.pageSetup).toBeUndefined();
    expect(setPageSetup(defaultPageSetup()).apply(score)).toBe(score);
    expect(setPageSetup({ ...defaultPageSetup(), staffHeightMm: 1 }).apply(score)).toBe(score);
    expect(setPageSetup({ ...defaultPageSetup(), paper: 'custom' }).apply(score)).toBe(score);
  });

  it('BC4: a custom size keeps its width and height; other papers drop stale custom numbers', () => {
    const score = createEmptyScore({ measures: 1 });
    const custom = setPageSetup({ ...defaultPageSetup(), paper: 'custom', widthMm: 150, heightMm: 220 }).apply(score);
    expect(custom.pageSetup?.widthMm).toBe(150);
    const a5 = setPageSetup({ ...defaultPageSetup(), paper: 'A5', widthMm: 150, heightMm: 220 }).apply(custom);
    expect(a5.pageSetup?.widthMm).toBeUndefined();
    expect(a5.pageSetup?.heightMm).toBeUndefined();
  });

  it('BC5: the system break command changes the layout: measure 4 of 8 starts the second system', () => {
    const score = createEmptyScore({ measures: 8 });
    const next = setSystemBreak(score.measures[3].id, true).apply(score);
    const layout = layoutScore(next, { width: 200 });
    expect(layout.systems.map((s) => s.measureIds?.length)).toEqual([3, 5]);
    expect(layout.systems[1].measureIds?.[0]).toBe(score.measures[3].id);
  });
});
