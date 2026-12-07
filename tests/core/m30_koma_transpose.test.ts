// SPDX-License-Identifier: GPL-3.0-or-later
// M30: transposing by an interval counted in AEU komas (core). See docs/design/m30-koma-transpose.md.
import { describe, expect, it } from 'vitest';
import { createEmptyScore, createNote, createPitch } from '../../src/core/factory';
import type { NoteEvent, PitchStep, Score } from '../../src/core/model';
import { setKeyAlters } from '../../src/core/structureCommands';
import { KOMA_INTERVAL_PRESETS, komaInterval, transposePitchByInterval, transposeScore, transposeScoreProblems } from '../../src/core/transposeScore';
import { komaToAlter, sameAlter } from '../../src/turkish/koma';

const NATURAL: Record<PitchStep, number> = { C: 0, D: 9, E: 18, F: 22, G: 31, A: 40, B: 49 };
/** The AEU position of a pitch in komas (octave 53); the sources of KT4 carry koma signs only, so an alteration is 4.5 komas per semitone. */
const position = (p: { step: PitchStep; octave: number; alter: number }): number => 53 * p.octave + NATURAL[p.step] + (p.alter * 9) / 2;

function scoreOf(pitches: Array<[PitchStep, number, number]>): Score {
  const score = structuredClone(createEmptyScore({ measures: 1 }));
  score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = pitches.map(([s, o, a]) => createNote({ pitches: [createPitch(s, o, a)], baseType: 'quarter' }));
  return score;
}
const notesOf = (score: Score): NoteEvent[] => score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events as NoteEvent[];

describe('M30: transpose by a koma interval', () => {
  it('KT1: a fifth of 31 komas turns B with 4 komas flat into F with 1 koma sharp (the case M18 refused)', () => {
    const p = transposePitchByInterval(createPitch('B', 4, komaToAlter(-4)), komaInterval(4, 31));
    expect([p.step, p.octave]).toEqual(['F', 5]);
    expect(sameAlter(p.alter, komaToAlter(1))).toBe(true);
  });

  it('KT2: Western signs count as in the AEU (sharp 4 komas, flat 5): F sharp up 31 komas is C sharp', () => {
    const p = transposePitchByInterval(createPitch('F', 4, 1), komaInterval(4, 31));
    expect([p.step, p.octave, p.alter]).toEqual(['C', 5, 1]);
    expect(transposePitchByInterval(createPitch('C', 4, 0), komaInterval(4, 31))).toMatchObject({ step: 'G', octave: 4, alter: 0 });
  });

  it('KT3: a result with no sign (2 komas below D) is refused with the count and nothing changes', () => {
    const score = scoreOf([['C', 4, 0], ['C', 5, 0]]);
    const iv = komaInterval(1, 7);
    // 2 notes and the 7 letters of the plain key signature, which also move by 7 komas
    expect(transposeScoreProblems(score, iv)).toEqual([{ code: 'no-sign', count: 9 }]);
    expect(() => transposeScore(iv).apply(score)).toThrow(/no-sign/);
  });

  it('KT3b: Western flats and sharps of a makam score move by a whole tone (9 komas) and stay Western or become natural', () => {
    const t = (s: PitchStep, a: number, iv = komaInterval(1, 9)) => {
      const p = transposePitchByInterval(createPitch(s, 4, a), iv);
      return `${p.step}${p.alter}`;
    };
    expect(t('B', -1)).toBe('C0');
    expect(t('E', -1)).toBe('F0');
    expect(t('F', 1)).toBe('G1');
    expect(t('B', -1, komaInterval(4, 31))).toBe('F0');
  });

  it('KT4: every interval of the list keeps its size in komas exactly, up and down', () => {
    const sources: Array<[PitchStep, number, number]> = [['C', 4, 0], ['D', 4, komaToAlter(-1)], ['E', 4, komaToAlter(4)], ['F', 4, komaToAlter(5)], ['G', 4, komaToAlter(-8)], ['A', 3, komaToAlter(1)], ['B', 3, komaToAlter(-4)]];
    let checked = 0;
    for (const preset of KOMA_INTERVAL_PRESETS) {
      for (const sign of [1, -1]) {
        const iv = { diatonic: sign * preset.diatonic, chromatic: sign * preset.chromatic, komas: sign * (preset.komas ?? 0) };
        for (const [s, o, a] of sources) {
          const p = createPitch(s, o, a);
          const t = transposePitchByInterval(p, iv);
          const moved = position(t) - position(p);
          // when the result has a sign the interval is exact; otherwise the half koma shows
          const komas = position(t) - 53 * t.octave - NATURAL[t.step];
          if (Math.abs(komas - Math.round(komas)) < 1e-6) {
            expect(moved).toBeCloseTo(iv.komas, 6);
            checked++;
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(200);
  });

  it('KT5: a whole tone of 9 komas: E to F with 5 komas (E-F is only 4 komas), B to C with 5 komas', () => {
    expect(transposePitchByInterval(createPitch('E', 4, 0), komaInterval(1, 9))).toMatchObject({ step: 'F', octave: 4 });
    const f = transposePitchByInterval(createPitch('E', 4, 0), komaInterval(1, 9));
    expect(sameAlter(f.alter, komaToAlter(5))).toBe(true);
    const c = transposePitchByInterval(createPitch('B', 3, 0), komaInterval(1, 9));
    expect([c.step, c.octave]).toEqual(['C', 4]);
    expect(sameAlter(c.alter, komaToAlter(5))).toBe(true);
  });

  it('KT6: up and down are the inverse of each other for the same interval', () => {
    const iv = komaInterval(4, 31);
    const down = { diatonic: -iv.diatonic, chromatic: -iv.chromatic, komas: -(iv.komas ?? 0) };
    const original = createPitch('B', 4, komaToAlter(-4));
    const back = transposePitchByInterval(transposePitchByInterval(original, iv), down);
    expect([back.step, back.octave]).toEqual(['B', 4]);
    expect(sameAlter(back.alter, original.alter)).toBe(true);
  });

  it('KT7: a makam key signature moves with koma values exact, the fifths follow the nearest semitones, notes and chord symbols too', () => {
    let score = scoreOf([['B', 4, komaToAlter(-4)]]);
    score = setKeyAlters(score.measures[0].id, { B: komaToAlter(-1) }, 'score').apply(score);
    const moved = transposeScore(komaInterval(3, 22)).apply(score);
    // B to E (a fourth): the koma flat stays a koma flat on E; the natural letters give the signature of a fourth up
    expect(sameAlter(moved.measures[0].keyAlters?.E ?? 9, komaToAlter(-1))).toBe(true);
    expect(moved.measures[0].keySig).toBe(-1);
    const n = notesOf(moved)[0].pitches[0];
    expect([n.step, n.octave]).toEqual(['E', 5]);
    expect(sameAlter(n.alter, komaToAlter(-4))).toBe(true);
  });

  it('KT8: the semitone intervals of M18 are unchanged by the optional koma field', () => {
    const p = transposePitchByInterval(createPitch('B', 4, komaToAlter(-4)), { diatonic: 4, chromatic: 7 });
    expect(sameAlter(p.alter, komaToAlter(0.5))).toBe(true);
  });

  it('KT10: a plain key moved by a whole tone gets a makam signature with koma signs (F and C with 5 komas), so the notes need no accidental for it', () => {
    const score = scoreOf([['E', 5, 0], ['B', 4, 0]]);
    const moved = transposeScore(komaInterval(1, 9)).apply(score);
    const ka = moved.measures[0].keyAlters ?? {};
    expect(Object.keys(ka).sort()).toEqual(['C', 'F']);
    expect(sameAlter(ka.F ?? 9, komaToAlter(5))).toBe(true);
    expect(sameAlter(ka.C ?? 9, komaToAlter(5))).toBe(true);
    // the notes are F and C with 5 komas, which is the signature itself
    expect(notesOf(moved).map((n) => `${n.pitches[0].step}${n.pitches[0].octave}`)).toEqual(['F5', 'C5']);
    // a semitone transposition keeps the plain Western signature
    expect(transposeScore({ diatonic: 1, chromatic: 2 }).apply(score).measures[0].keyAlters).toBeUndefined();
  });
});
