// SPDX-License-Identifier: GPL-3.0-or-later
// M15-1: the Arel-Ezgi-Uzdilek koma signs: values, glyph table, the accidental tracker and the layout.
import { describe, expect, it, vi } from 'vitest';
import { createEmptyScore, createNote, createPitch } from '../../src/core/factory';
import type { Score } from '../../src/core/model';
import { MeasureAccidentalTracker } from '../../src/layout/accidentals';
import { layoutScore } from '../../src/layout/layoutScore';
import { getGlyphCodepoint } from '../../src/layout/smufl';
import { getGlyphPath } from '../../src/render/glyphPaths.generated';
import { KOMA_COUNTS, alterToKoma, komaGlyphFor, komaToAlter, sameAlter } from '../../src/turkish/koma';

const NAMES: Record<number, string> = {
  1: 'accidentalKomaSharp',
  4: 'accidentalBakiyeSharp',
  5: 'accidentalKucukMucennebSharp',
  8: 'accidentalBuyukMucennebSharp',
  [-1]: 'accidentalKomaFlat',
  [-4]: 'accidentalBakiyeFlat',
  [-5]: 'accidentalKucukMucennebFlat',
  [-8]: 'accidentalBuyukMucennebFlat',
};

function scoreWith(alters: number[]): Score {
  const score = createEmptyScore({ numMeasures: 1 } as never);
  const m0 = score.measures[0];
  score.parts[0].staves[0].measures[m0.id].voices[0].events = alters.map((a) =>
    createNote({ pitches: [createPitch('E', 5, a)], baseType: 'quarter' })
  );
  return score;
}

function accGlyphs(score: Score): string[] {
  return layoutScore(score, { width: 70 })
    .systems[0].items.filter((it) => it.kind === 'glyph' && (it.glyph ?? '').startsWith('accidental') && it.eventId)
    .map((it) => it.glyph as string);
}

describe('M15-1 koma values', () => {
  it('KO1: a koma is 2/9 of a semitone, so 9 komas are a whole tone and 4 komas are 8/9 of a semitone', () => {
    expect(komaToAlter(1)).toBeCloseTo(0.2222222, 6);
    expect(komaToAlter(9)).toBeCloseTo(2, 9);
    expect(komaToAlter(4)).toBeCloseTo(0.8888889, 6);
    expect(komaToAlter(0)).toBe(0);
  });

  it('KO2: sameAlter ignores rounding but separates different signs', () => {
    expect(sameAlter(komaToAlter(5), 5 * (2 / 9) + 1e-9)).toBe(true);
    expect(sameAlter(komaToAlter(4), komaToAlter(5))).toBe(false);
    expect(sameAlter(1, komaToAlter(5))).toBe(false);
  });

  it('KO3: the eight AEU signs map both ways; whole and other values have no koma sign', () => {
    expect([...KOMA_COUNTS]).toEqual([-8, -5, -4, -1, 1, 4, 5, 8]);
    for (const [count, glyph] of Object.entries(NAMES)) {
      expect(alterToKoma(komaToAlter(Number(count)))).toBe(Number(count));
      expect(komaGlyphFor(komaToAlter(Number(count)))).toBe(glyph);
    }
    for (const alter of [0, 1, -1, 2, 0.5, -0.5, 0.3]) {
      expect(alterToKoma(alter)).toBeUndefined();
      expect(komaGlyphFor(alter)).toBeUndefined();
    }
  });

  it('KO4: every sign exists in the font data and has a drawn path', () => {
    for (const glyph of Object.values(NAMES)) {
      expect(getGlyphCodepoint(glyph)).toMatch(/^U\+E44[0-7]$/);
      expect(getGlyphPath(glyph)).toBeTruthy();
    }
  });
});

describe('M15-1 accidental tracker and layout', () => {
  it('KO5: the tracker returns the sign, repeats nothing in the bar, and a natural cancels it', () => {
    const tracker = new MeasureAccidentalTracker(0);
    const bakiye = { step: 'F' as const, octave: 4, alter: komaToAlter(4) };
    expect(tracker.processPitch(bakiye)).toBe('accidentalBakiyeSharp');
    expect(tracker.processPitch(bakiye)).toBeNull();
    expect(tracker.processPitch({ ...bakiye, alter: komaToAlter(5) })).toBe('accidentalKucukMucennebSharp');
    expect(tracker.processPitch({ ...bakiye, alter: 0 })).toBe('accidentalNatural');
  });

  it('KO6: a sign shows on a note even where the key signature has a sharp, and the old microtone warning stays for other values', () => {
    const tracker = new MeasureAccidentalTracker(1);
    expect(tracker.processPitch({ step: 'F', octave: 4, alter: komaToAlter(-1) })).toBe('accidentalKomaFlat');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(tracker.processPitch({ step: 'C', octave: 4, alter: 0.5 })).toBeNull();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('KO7: the layout draws the koma sign before the note, once per bar for a repeated pitch', () => {
    const score = scoreWith([komaToAlter(1), komaToAlter(1), komaToAlter(-8), 0]);
    expect(accGlyphs(score)).toEqual(['accidentalKomaSharp', 'accidentalBuyukMucennebFlat', 'accidentalNatural']);
  });
});
