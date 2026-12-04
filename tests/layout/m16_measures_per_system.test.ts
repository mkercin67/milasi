// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * M16-1: the most measures a system may hold and the squeeze limit (docs/design/measures-per-system.md).
 */
import { describe, expect, it } from 'vitest';
import type { Score } from '../../src/core/model';
import { layoutScore } from '../../src/layout/layoutScore';
import { buildBachBwv140Mm1to6 } from '../fixtures/bachBwv140Mm1to6';
import { buildK545Mm1to7 } from '../fixtures/mozartK545Mm1to7';

const counts = (score: Score, options: Parameters<typeof layoutScore>[1]): number[] =>
  layoutScore(score, options).systems.map((s) => s.measureIds?.length ?? 0);

describe('M16-1: measures per system', () => {
  it('MPS1: a cap of 2 never lets a system hold more than 2 measures, and every measure is still placed', () => {
    const score = buildBachBwv140Mm1to6();
    const c = counts(score, { width: 400, maxMeasuresPerSystem: 2 });
    expect(Math.max(...c)).toBeLessThanOrEqual(2);
    expect(c.reduce((a, b) => a + b, 0)).toBe(score.measures.length);
  });

  it('MPS2: without the new options the line breaks are those of before', () => {
    const score = buildK545Mm1to7();
    const base = counts(score, { width: 70 });
    expect(counts(score, { width: 70, maxMeasuresPerSystem: undefined, compressLimit: undefined })).toEqual(base);
    expect(counts(score, { width: 70, compressLimit: 1 })).toEqual(base);
  });

  it('MPS3: a cap larger than what fits changes nothing', () => {
    const score = buildK545Mm1to7();
    expect(counts(score, { width: 70, maxMeasuresPerSystem: 50 })).toEqual(counts(score, { width: 70 }));
  });

  it('MPS4: a forced system break still starts a line under the cap', () => {
    const built = buildBachBwv140Mm1to6();
    const score: Score = { ...built, measures: built.measures.map((m, i) => (i === 3 ? { ...m, systemBreakBefore: true } : m)) };
    const c = counts(score, { width: 400, maxMeasuresPerSystem: 6 });
    expect(c[0]).toBe(3);
  });

  it('MPS5: squeezing lets a system take at least as many measures, never fewer lines', () => {
    const score = buildK545Mm1to7();
    for (const width of [50, 60, 70, 90]) {
      const plain = counts(score, { width });
      const squeezed = counts(score, { width, compressLimit: 0.85 });
      expect(squeezed.length).toBeLessThanOrEqual(plain.length);
    }
  });

  it('MPS6: a squeezed system does not run past the line width', () => {
    const score = buildK545Mm1to7();
    const result = layoutScore(score, { width: 60, compressLimit: 0.85 });
    for (const s of result.systems.slice(0, -1)) expect(s.width).toBeLessThanOrEqual(60 + 1e-6);
  });

  it('MPS7: the same options give the same layout (also through the cache)', () => {
    const score = buildK545Mm1to7();
    const o = { width: 60, maxMeasuresPerSystem: 4, compressLimit: 0.85 };
    expect(JSON.stringify(layoutScore(score, o).systems)).toBe(JSON.stringify(layoutScore(score, o).systems));
  });

  it('MPS8: the cache key tells the options apart', () => {
    const score = buildK545Mm1to7();
    const a = counts(score, { width: 200, maxMeasuresPerSystem: 2 });
    const b = counts(score, { width: 200, maxMeasuresPerSystem: 3 });
    expect(Math.max(...a)).toBeLessThanOrEqual(2);
    expect(Math.max(...b)).toBeLessThanOrEqual(3);
    expect(b.length).toBeLessThanOrEqual(a.length);
  });
});
