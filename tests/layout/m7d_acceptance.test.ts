// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * M7d-5 acceptance: pagination of a long generated four-staff score with three lyric verses and of every M7c
 * acceptance fixture, in the default A4 page and in two other page setups. The same properties each time.
 */
import { describe, expect, it } from 'vitest';
import { deleteEvent, insertNote, setPageBreak, setPageSetup } from '../../src/core/commands';
import { applyTemplate } from '../../src/core/ensembleCommands';
import { createEmptyScore, createNote, createPitch } from '../../src/core/factory';
import type { Score } from '../../src/core/model';
import { pasteLyrics } from '../../src/core/notationCommands';
import { defaultPageSetup, pageGeometry } from '../../src/core/pageSetup';
import { layoutScore } from '../../src/layout/layoutScore';
import { buildPageSheet } from '../../src/layout/pageSheet';
import { pageLayoutOptions, paginate, systemExtent } from '../../src/layout/paginate';
import { buildBachBwv140KeyboardMm1to6, buildBachBwv140Mm1to6 } from '../fixtures/bachBwv140Mm1to6';
import { buildBeethovenOp18No1Mm1to8 } from '../fixtures/beethovenOp18No1Mm1to8';
import { buildBreidenbachMeditationMm13to21 } from '../fixtures/breidenbachMeditationMm13to21';
import { buildBreidenbachMeditationMm148to153 } from '../fixtures/breidenbachMeditationMm148to153';
import { buildHoffstetterSerenadeMm0to8 } from '../fixtures/hoffstetterSerenadeMm0to8';
import { buildBwv772Mm1to7 } from '../fixtures/bwv772Mm1to7';
import { buildK545Mm1to7 } from '../fixtures/mozartK545Mm1to7';
import { buildSchubertD547Mm1to5 } from '../fixtures/schubertD547Mm1to5';

function quartetWithVerses(measures: number): Score {
  let score = applyTemplate('stringQuartet').apply(createEmptyScore({ measures }));
  for (const p of score.parts) {
    for (const st of p.staves) {
      for (const m of score.measures) {
        const rest = st.measures[m.id].voices[0].events[0].id;
        for (let i = 0; i < 4; i++) {
          const ev = createNote({ pitches: [createPitch('C', 4)], baseType: 'quarter' });
          score = insertNote({ partId: p.id, staffId: st.id, measureId: m.id, voiceIndex: 1, index: i, event: ev }).apply(score);
        }
        score = deleteEvent(rest).apply(score);
      }
    }
  }
  const text = Array.from({ length: measures * 4 }, (_, i) => `w${i}`).join(' ');
  for (const p of score.parts) {
    for (const st of p.staves) {
      const first = st.measures[score.measures[0].id].voices[0].events[0].id;
      for (const verse of [1, 2, 3]) score = pasteLyrics(first, text, undefined, verse).apply(score);
    }
  }
  return { ...score, meta: { ...score.meta, title: 'Quartet', composer: 'A. Composer' } };
}

/** The properties every pagination must have; returns the page count. */
function checkPagination(score: Score): number {
  const layout = layoutScore(score, pageLayoutOptions(score));
  const pages = paginate(layout, score);
  const geo = pageGeometry(score.pageSetup ?? defaultPageSetup());
  const limit = geo?.printableHeightSp ?? 0;
  expect(pages.length).toBeGreaterThan(0);
  expect(pages.flatMap((p) => p.systems.map((s) => s.systemIndex))).toEqual(layout.systems.map((s) => s.index));
  expect(pages[0].titleBlock).toBe(true);
  expect(pages.map((p) => p.number)).toEqual(pages.map((_, i) => i + 1));
  for (const page of pages) {
    expect(page.oversize).toBe(false);
    for (const pl of page.systems) {
      const ext = systemExtent(layout.systems[pl.systemIndex]);
      expect(pl.y + ext.bottom).toBeLessThanOrEqual(limit + 1e-9);
      expect(pl.y - ext.top).toBeGreaterThanOrEqual(page.headerHeightSp - 1e-9);
    }
  }
  // every page can be turned into a sheet
  pages.forEach((_, i) => {
    const sheet = buildPageSheet(layout, pages, i, score);
    expect(sheet.layout.systems.length).toBeGreaterThanOrEqual(pages[i].systems.length);
  });
  return pages.length;
}

const A5_LANDSCAPE = { ...defaultPageSetup(), paper: 'A5' as const, orientation: 'landscape' as const };
const LETTER_BIG_STAFF = { ...defaultPageSetup(), paper: 'Letter' as const, staffHeightMm: 8 };

describe('M7d-5 acceptance: pagination', () => {
  it('PAC1: a 40-measure string quartet with three verses runs to six A4 pages (2, 2, 2, 2, 2, 1 systems)', () => {
    const score = quartetWithVerses(40);
    const layout = layoutScore(score, pageLayoutOptions(score));
    const pages = paginate(layout, score);
    expect(pages.map((p) => p.systems.length)).toEqual([2, 2, 2, 2, 2, 1]);
    expect(checkPagination(score)).toBe(6);
  });

  it('PAC2: the same quartet keeps every property on A5 landscape and on Letter with a larger staff', () => {
    const base = quartetWithVerses(40);
    expect(checkPagination(setPageSetup(A5_LANDSCAPE).apply(base))).toBeGreaterThan(6);
    expect(checkPagination(setPageSetup(LETTER_BIG_STAFF).apply(base))).toBeGreaterThan(1);
  });

  it('PAC3: every M7c acceptance fixture paginates on A4, A5 landscape and Letter', () => {
    const fixtures = [
      buildBeethovenOp18No1Mm1to8(),
      buildBachBwv140Mm1to6(),
      buildBachBwv140KeyboardMm1to6(),
      buildSchubertD547Mm1to5(),
      buildK545Mm1to7(),
      buildBwv772Mm1to7(),
      buildBreidenbachMeditationMm13to21(),
      buildBreidenbachMeditationMm148to153(),
      buildHoffstetterSerenadeMm0to8(),
    ];
    for (const fx of fixtures) {
      checkPagination(fx);
      checkPagination(setPageSetup(A5_LANDSCAPE).apply(fx));
      checkPagination(setPageSetup(LETTER_BIG_STAFF).apply(fx));
    }
  });

  it('PAC4: a page break in the quartet moves that measure to the top of a new page and adds one page at most', () => {
    const base = quartetWithVerses(40);
    const withBreak = setPageBreak(base.measures[9].id, true).apply(base);
    const layout = layoutScore(withBreak, pageLayoutOptions(withBreak));
    const pages = paginate(layout, withBreak);
    const holder = pages.find((p) => p.systems.some((pl) => layout.systems[pl.systemIndex].measureIds?.[0] === base.measures[9].id));
    expect(holder).toBeDefined();
    expect(layout.systems[holder?.systems[0].systemIndex ?? 0].measureIds?.[0]).toBe(base.measures[9].id);
    expect(pages.length).toBeLessThanOrEqual(7);
    checkPagination(withBreak);
  });

  it('PAC5: building the sheet layout of each page takes well under 15 ms (design gate)', () => {
    const score = quartetWithVerses(40);
    const layout = layoutScore(score, pageLayoutOptions(score));
    const pages = paginate(layout, score);
    for (let i = 0; i < 3; i++) pages.forEach((_, p) => buildPageSheet(layout, pages, p, score));
    const times: number[] = [];
    for (let round = 0; round < 10; round++) {
      pages.forEach((_, p) => {
        const t0 = performance.now();
        buildPageSheet(layout, pages, p, score);
        times.push(performance.now() - t0);
      });
    }
    times.sort((a, b) => a - b);
    const median = times[Math.floor(times.length / 2)];
    console.log(`[PERF] buildPageSheet: median ${median.toFixed(3)} ms over ${times.length} runs`);
    expect(median).toBeLessThanOrEqual(15);
  });
});
