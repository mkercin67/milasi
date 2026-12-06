// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * M15-7a: the Turkish folk music sign table (digits over the ordinary sharp or flat).
 * Source of the rule: Atalay, "Türk Müziğinde 'Komalı Ses' Var mıdır?", p. 39; see docs/design/m15-folk-signs.md.
 */
import { describe, expect, it } from 'vitest';
import {
  FOLK_KOMA_COUNTS,
  KOMA_COUNTS,
  alterLadderFor,
  folkKomaFor,
  folkSignFor,
  komaCountsFor,
  komaToAlter,
  stepAlter,
} from '../../src/turkish/koma';

describe('M15-7a: folk sign table', () => {
  it('FS1: the folk set has the digits 1 to 7 on both sides and nothing else', () => {
    expect([...FOLK_KOMA_COUNTS]).toEqual([-7, -6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6, 7]);
    expect([...komaCountsFor('folk')]).toEqual([...FOLK_KOMA_COUNTS]);
    expect([...komaCountsFor('aeu')]).toEqual([...KOMA_COUNTS]);
  });

  it('FS2: a koma alteration is the ordinary sharp or flat with its digit', () => {
    expect(folkSignFor(komaToAlter(3))).toEqual({ glyph: 'accidentalSharp', digit: 3 });
    expect(folkSignFor(komaToAlter(-2))).toEqual({ glyph: 'accidentalFlat', digit: 2 });
    expect(folkSignFor(komaToAlter(4) + 1e-9)).toEqual({ glyph: 'accidentalSharp', digit: 4 });
    for (const count of FOLK_KOMA_COUNTS) {
      expect(folkKomaFor(komaToAlter(count))).toBe(count);
    }
  });

  it('FS3: the semitone, the whole tone, 8 and 9 komas and quarter tones have no folk digit', () => {
    for (const alter of [0, 1, -1, 2, -2, 0.5, -0.5, komaToAlter(8), komaToAlter(-8), komaToAlter(9)]) {
      expect(folkSignFor(alter)).toBeUndefined();
      expect(folkKomaFor(alter)).toBeUndefined();
    }
  });

  it('FS4: stepping up in the folk set goes 1 to 7 komas with the semitone between 4 and 5, then the whole tone', () => {
    const seen: number[] = [];
    let alter = 0;
    for (let i = 0; i < 11; i++) {
      alter = stepAlter(alter, 1, 'folk');
      seen.push(alter);
    }
    const expected = [1, 2, 3, 4].map(komaToAlter).concat([1], [5, 6, 7].map(komaToAlter), [2, 2, 2]);
    expect(seen).toHaveLength(expected.length);
    seen.forEach((value, index) => expect(value).toBeCloseTo(expected[index]!, 9));
  });

  it('FS5: the AEU ladder and its default step are unchanged', () => {
    expect(alterLadderFor('aeu')).toEqual(alterLadderFor('aeu').slice().sort((a, b) => a - b));
    expect(stepAlter(0, 1)).toBeCloseTo(komaToAlter(1), 9);
    expect(stepAlter(komaToAlter(1), 1)).toBeCloseTo(komaToAlter(4), 9);
    expect(stepAlter(komaToAlter(1), 1, 'folk')).toBeCloseTo(komaToAlter(2), 9);
  });
});
