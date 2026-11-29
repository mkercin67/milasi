// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { createEmptyScore } from '../../src/core/factory';
import type { Score } from '../../src/core/model';
import { layoutScore } from '../../src/layout/layoutScore';
import { buildPageSheet } from '../../src/layout/pageSheet';
import { geometryOf, pageLayoutOptions, paginate } from '../../src/layout/paginate';

const longScore = (measures: number): Score => {
  const s = createEmptyScore({ measures });
  return { ...s, meta: { ...s.meta, title: 'Etude', composer: 'A. Composer' } };
};
const run = (score: Score) => {
  const layout = layoutScore(score, pageLayoutOptions(score));
  return { layout, pages: paginate(layout, score) };
};

describe('M7d-4: page sheets', () => {
  it('PS1: the view box is the paper: A4 portrait 120 x 169.71 sp, starting at minus the margins', () => {
    const score = longScore(120);
    const { layout, pages } = run(score);
    const sheet = buildPageSheet(layout, pages, 0, score);
    expect(sheet.viewBox.width).toBeCloseTo(120, 6);
    expect(sheet.viewBox.height).toBeCloseTo(169.7143, 4);
    expect(sheet.viewBox.x).toBeCloseTo(-8.5714, 4);
    expect(sheet.viewBox.y).toBeCloseTo(-8.5714, 4);
  });

  it('PS2: on page 1 the title block stays where the layout put it (same absolute height), and there is no running header', () => {
    const score = longScore(120);
    const { layout, pages } = run(score);
    const sheet = buildPageSheet(layout, pages, 0, score);
    const origTitle = layout.systems[0].items.find((i) => i.id === 'header-title');
    const own = sheet.layout.systems[0];
    const title = own.items.find((i) => i.id === 'header-title');
    expect(origTitle).toBeDefined();
    expect(title).toBeDefined();
    expect(own.y + (title?.y ?? 0)).toBeCloseTo(layout.systems[0].y + (origTitle?.y ?? 0), 6);
    expect(own.items.some((i) => i.id.includes('running-title'))).toBe(false);
  });

  it('PS3: page 2 has a running header with the title on the left and the page number on the right', () => {
    const score = longScore(120);
    const { layout, pages } = run(score);
    const sheet = buildPageSheet(layout, pages, 1, score);
    const first = sheet.layout.systems.find((s) => s.items.some((i) => i.id === 'page-2-number'));
    expect(first).toBeDefined();
    const title = first?.items.find((i) => i.id === 'page-2-running-title');
    const num = first?.items.find((i) => i.id === 'page-2-number');
    expect(title?.text).toBe('Etude');
    expect(num?.text).toBe('2');
    expect(num?.x).toBeCloseTo(geometryOf(score).printableWidthSp, 6);
    expect((first?.y ?? 0) + (title?.y ?? 0)).toBeCloseTo(1.6, 6);
  });

  it('PS4: a middle page holds its own systems plus the last system of the page before and the first of the page after, both outside the sheet', () => {
    const score = longScore(300);
    const { layout, pages } = run(score);
    expect(pages.length).toBeGreaterThanOrEqual(3);
    const geo = geometryOf(score);
    const sheet = buildPageSheet(layout, pages, 1, score);
    const own = pages[1].systems.length;
    expect(sheet.layout.systems).toHaveLength(own + 2);
    expect(sheet.layout.systems.map((s) => s.index)).toEqual(sheet.layout.systems.map((_, i) => i));
    const before = sheet.layout.systems[0];
    const after = sheet.layout.systems[sheet.layout.systems.length - 1];
    expect(before.y + 4).toBeLessThan(sheet.viewBox.y);
    expect(after.y).toBeGreaterThan(sheet.viewBox.y + geo.heightSp);
  });

  it('PS5: the first page has no neighbour before it and the last page none after it', () => {
    const score = longScore(120);
    const { layout, pages } = run(score);
    const first = buildPageSheet(layout, pages, 0, score);
    expect(first.layout.systems).toHaveLength(pages[0].systems.length + 1);
    const last = buildPageSheet(layout, pages, pages.length - 1, score);
    expect(last.layout.systems).toHaveLength(pages[pages.length - 1].systems.length + 1);
  });

  it('PS6: building a sheet does not change the layout it was built from', () => {
    const score = longScore(60);
    const { layout, pages } = run(score);
    const before = JSON.stringify(layout.systems.map((s) => [s.index, s.y, s.items.length]));
    buildPageSheet(layout, pages, 0, score);
    buildPageSheet(layout, pages, pages.length - 1, score);
    expect(JSON.stringify(layout.systems.map((s) => [s.index, s.y, s.items.length]))).toBe(before);
  });
});
