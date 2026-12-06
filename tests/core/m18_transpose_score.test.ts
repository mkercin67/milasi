// SPDX-License-Identifier: GPL-3.0-or-later
// M18: transposing a whole score by an interval (core). Pitch spelling, key signatures, koma values, chord symbols,
// grace notes, percussion, refusals. See docs/design/m18-transpose.md.
import { describe, expect, it } from 'vitest';
import { createEmptyScore, createNote, createPitch } from '../../src/core/factory';
import type { NoteEvent, PitchStep, Score } from '../../src/core/model';
import { setKeyAlters } from '../../src/core/structureCommands';
import { INTERVAL_PRESETS, transposeFifthsByInterval, transposePitchByInterval, transposeScore, transposeScoreProblems } from '../../src/core/transposeScore';
import { validateScore } from '../../src/core/validate';
import { komaToAlter, sameAlter } from '../../src/turkish/koma';

const up = (id: string) => INTERVAL_PRESETS.find((p) => p.id === id)!;
const down = (id: string) => ({ diatonic: -up(id).diatonic, chromatic: -up(id).chromatic });
const name = (p: { step: PitchStep; octave: number; alter: number }): string => `${p.step}${p.octave}:${p.alter}`;

function scoreOf(pitches: Array<[PitchStep, number, number]>): Score {
  const score = structuredClone(createEmptyScore({ measures: 1 }));
  score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = pitches.map(([s, o, a]) => createNote({ pitches: [createPitch(s, o, a)], baseType: 'quarter' }));
  return score;
}
const notesOf = (score: Score): NoteEvent[] => score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events as NoteEvent[];

describe('M18: transpose by interval', () => {
  it('TS1: letters and alterations follow the interval, up and down', () => {
    const t = (s: PitchStep, o: number, a: number, iv: { diatonic: number; chromatic: number }) => name(transposePitchByInterval(createPitch(s, o, a), iv));
    expect(t('C', 4, 0, up('M3'))).toBe('E4:0');
    expect(t('C', 4, 0, up('P5'))).toBe('G4:0');
    expect(t('B', 4, -1, up('M2'))).toBe('C5:0');
    expect(t('F', 4, 1, up('m3'))).toBe('A4:0');
    expect(t('C', 4, 0, down('M3'))).toBe('A3:-1');
    expect(t('C', 4, 0, up('P8'))).toBe('C5:0');
    expect(t('E', 4, 0, up('M2'))).toBe('F4:1');
  });

  it('TS2: key signatures move by the matching fifths and wrap beyond seven signs', () => {
    expect(transposeFifthsByInterval(0, up('P5'))).toBe(1);
    expect(transposeFifthsByInterval(2, up('M2'))).toBe(4);
    expect(transposeFifthsByInterval(6, up('P5'))).toBe(7);
    expect(transposeFifthsByInterval(7, up('P5'))).toBe(-4);
    expect(transposeFifthsByInterval(0, down('m3'))).toBe(3);
  });

  it('TS3: a koma value stays the same deviation (B bakiye flat up a fourth is E bakiye flat)', () => {
    const score = transposeScore(up('P4')).apply(scoreOf([['B', 4, komaToAlter(-4)]]));
    const p = notesOf(score)[0].pitches[0];
    expect([p.step, p.octave]).toEqual(['E', 5]);
    expect(sameAlter(p.alter, komaToAlter(-4))).toBe(true);
  });

  it('TS4: a result with no sign is refused, with the count, and the score is not changed', () => {
    const score = scoreOf([['B', 4, komaToAlter(-4)], ['C', 5, 0]]);
    expect(transposeScoreProblems(score, up('P5'))).toEqual([{ code: 'no-sign', count: 1 }]);
    expect(() => transposeScore(up('P5')).apply(score)).toThrow(/no-sign/);
    expect(name(notesOf(score)[0].pitches[0])).toBe(`B4:${komaToAlter(-4)}`);
  });

  it('TS5: a custom key signature moves letter by letter, koma values stay, and refusal covers it too', () => {
    let score = scoreOf([['C', 5, 0]]);
    score = setKeyAlters(score.measures[0].id, { B: komaToAlter(-1) }, 'score').apply(score);
    const moved = transposeScore(up('m3')).apply(score);
    // every letter moves: the natural letters give the E flat signature (E, A, B flat), the koma flat B gives D koma flat
    expect(Object.keys(moved.measures[0].keyAlters ?? {}).sort()).toEqual(['A', 'B', 'D', 'E']);
    expect(moved.measures[0].keyAlters?.E).toBe(-1);
    expect(sameAlter(moved.measures[0].keyAlters?.D ?? 9, komaToAlter(-1))).toBe(true);
    expect(moved.measures[0].keySig).toBe(-3);
    // F with 4 komas up a minor third has no sign (A with half a koma)
    let bad = scoreOf([['C', 5, 0]]);
    bad = setKeyAlters(bad.measures[0].id, { F: komaToAlter(4) }, 'score').apply(bad);
    expect(transposeScoreProblems(bad, up('m3'))).toEqual([{ code: 'no-sign', count: 1 }]);
  });

  it('TS6: notes that would leave the piano range are refused', () => {
    const score = scoreOf([['C', 8, 0], ['C', 4, 0]]);
    expect(transposeScoreProblems(score, up('M2'))).toEqual([{ code: 'out-of-range', count: 1 }]);
    expect(() => transposeScore(up('M2')).apply(score)).toThrow(/out-of-range/);
  });

  it('TS7: grace notes, chord symbols and ties move too; the result is a valid score', () => {
    const score = structuredClone(scoreOf([['C', 4, 0], ['D', 4, 0], ['E', 4, 0], ['F', 4, 0]]));
    const evs = notesOf(score);
    evs[0].graces = [{ kind: 'acciaccatura', pitch: createPitch('B', 3, 0), baseType: 'eighth' }] as NoteEvent['graces'];
    evs[0].chordSymbol = { root: { step: 'C', alter: 0 }, kind: 'major', bass: { step: 'E', alter: 0 } };
    const moved = transposeScore(up('M2')).apply(score);
    const m = notesOf(moved);
    expect(m.map((n) => name(n.pitches[0]))).toEqual(['D4:0', 'E4:0', 'F4:1', 'G4:0']);
    expect(name(m[0].graces![0].pitch)).toBe('C4:1');
    expect(m[0].chordSymbol).toEqual({ root: { step: 'D', alter: 0 }, kind: 'major', bass: { step: 'F', alter: 1 } });
    expect(validateScore(moved).filter((p) => p.severity === 'error')).toEqual([]);
  });

  it('TS8: a percussion part is not transposed', () => {
    const score = structuredClone(scoreOf([['C', 4, 0]]));
    score.parts[0].drumKey = 38;
    const moved = transposeScore(up('M2')).apply(score);
    expect(name(notesOf(moved)[0].pitches[0])).toBe('C4:0');
  });
});
