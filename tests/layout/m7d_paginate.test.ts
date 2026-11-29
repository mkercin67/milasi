// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { applyTemplate } from '../../src/core/ensembleCommands';
import { createEmptyScore } from '../../src/core/factory';
import type { Score } from '../../src/core/model';
import { defaultPageSetup, pageGeometry } from '../../src/core/pageSetup';
import { layoutScore } from '../../src/layout/layoutScore';
import { HEADER_CONTENT_GAP_SP, pageLayoutOptions, paginate, RUNNING_HEADER_SP, systemExtent } from '../../src/layout/paginate';

const longScore = (measures: number): Score => {
  const s = createEmptyScore({ measures });
  return { ...s, meta: { ...s.meta, title: 'Etude', composer: 'A. Composer' } };
};
const run = (score: Score) => {
  const layout = layoutScore(score, pageLayoutOptions(score));
  return { layout, pages: paginate(layout, score) };
};
const printable = (score: Score): number => pageGeometry(score.pageSetup ?? defaultPageSetup())?.printableHeightSp ?? 0;

describe('M7d-2: pagination', () => {
  it('PA1: a short score is one page with the title block; the first system sits below it', () => {
    const score = longScore(4);
    const { layout, pages } = run(score);
    expect(pages).toHaveLength(1);
    expect(pages[0].number).toBe(1);
    expect(pages[0].titleBlock).toBe(true);
    expect(pages[0].runningTitle).toBe('');
    expect(pages[0].systems.map((p) => p.systemIndex)).toEqual(layout.systems.map((s) => s.index));
    expect(pages[0].systems[0].y).toBeGreaterThan(pages[0].headerHeightSp);
    expect(pages[0].justified).toBe(false);
  });

  it('PA2: a long score fills several pages; every system is on exactly one page, in order', () => {
    const score = longScore(120);
    const { layout, pages } = run(score);
    expect(pages.length).toBeGreaterThan(1);
    const all = pages.flatMap((p) => p.systems.map((pl) => pl.systemIndex));
    expect(all).toEqual(layout.systems.map((s) => s.index));
  });

  it('PA3: no system crosses the printable height or the header of its page', () => {
    const score = longScore(120);
    const { layout, pages } = run(score);
    const limit = printable(score);
    for (const page of pages) {
      expect(page.oversize).toBe(false);
      for (const pl of page.systems) {
        const ext = systemExtent(layout.systems[pl.systemIndex]);
        expect(pl.y + ext.bottom).toBeLessThanOrEqual(limit + 1e-9);
        expect(pl.y - ext.top).toBeGreaterThanOrEqual(page.headerHeightSp - 1e-9);
      }
    }
  });

  it('PA4: page numbers run 1, 2, 3 ...; pages after the first have a running header with the score title', () => {
    const { pages } = run(longScore(120));
    expect(pages.map((p) => p.number)).toEqual(pages.map((_, i) => i + 1));
    expect(pages.slice(1).every((p) => !p.titleBlock && p.runningTitle === 'Etude')).toBe(true);
    expect(pages[1].headerHeightSp).toBe(RUNNING_HEADER_SP + HEADER_CONTENT_GAP_SP);
  });

  it('PA5: a pageBreakBefore starts a new page at that measure, and the page before it is not stretched', () => {
    const base = longScore(20);
    const score: Score = { ...base, measures: base.measures.map((m, i) => (i === 6 ? { ...m, pageBreakBefore: true } : m)) };
    const { layout, pages } = run(score);
    expect(pages.length).toBeGreaterThanOrEqual(2);
    const firstOnPage2 = layout.systems[pages[1].systems[0].systemIndex];
    expect(firstOnPage2.measureIds?.[0]).toBe(score.measures[6].id);
    expect(pages[0].justified).toBe(false);
  });

  it('PA6: a full page that ends because the next system does not fit is stretched; the last page never is', () => {
    const { layout, pages } = run(longScore(120));
    const limit = printable(longScore(120));
    expect(pages[0].justified).toBe(true);
    expect(pages[0].contentBottomSp).toBeLessThanOrEqual(limit + 1e-9);
    const last = pages[pages.length - 1];
    expect(last.justified).toBe(false);
    // stretched gaps are larger than the layout's own pitch
    const a = pages[0].systems[0];
    const b = pages[0].systems[1];
    const pitch = layout.systems[b.systemIndex].y - layout.systems[a.systemIndex].y;
    expect(b.y - a.y).toBeGreaterThan(pitch);
  });

  it('PA7: a system taller than the printable area is placed alone on its page and flagged, not looped on', () => {
    const quartet = applyTemplate('stringQuartet').apply(createEmptyScore({ measures: 3 }));
    const score: Score = {
      ...quartet,
      pageSetup: { paper: 'custom', orientation: 'portrait', widthMm: 100, heightMm: 100, marginsMm: { top: 5, bottom: 5, left: 5, right: 5 }, staffHeightMm: 12 },
    };
    const { pages } = run(score);
    expect(pages.length).toBeGreaterThanOrEqual(1);
    expect(pages.some((p) => p.oversize)).toBe(true);
    expect(pages.every((p) => p.systems.length >= 1)).toBe(true);
  });

  it('PA8: the layout width for a score is the printable width of its page (102.857 sp for A4 portrait)', () => {
    expect(pageLayoutOptions(createEmptyScore({ measures: 1 })).width).toBeCloseTo(102.8571, 4);
  });

  it('PA9: layoutScore lists the measures of each system, every measure once, in order', () => {
    const score = longScore(30);
    const layout = layoutScore(score, pageLayoutOptions(score));
    expect(layout.systems.flatMap((s) => s.measureIds ?? [])).toEqual(score.measures.map((m) => m.id));
  });

  it('PA10: a page break also breaks the system, even in the middle of a line', () => {
    const base = longScore(8);
    const score: Score = { ...base, measures: base.measures.map((m, i) => (i === 3 ? { ...m, pageBreakBefore: true } : m)) };
    const layout = layoutScore(score, { width: 200 });
    expect(layout.systems.map((s) => (s.measureIds ?? []).length)).toEqual([3, 5]);
  });
});
