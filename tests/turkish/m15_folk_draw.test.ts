// SPDX-License-Identifier: GPL-3.0-or-later
// M15-7b: the folk sign set is drawn as an ordinary sharp or flat with a digit above it (note, bar memory, key signature).
import { describe, expect, it, vi } from 'vitest';
import { createEmptyScore, createNote, createPitch } from '../../src/core/factory';
import type { Score } from '../../src/core/model';
import { setKeyAlters, setScoreSignSet } from '../../src/core/structureCommands';
import { validateScore } from '../../src/core/validate';
import { MeasureAccidentalTracker } from '../../src/layout/accidentals';
import { layoutScore } from '../../src/layout/layoutScore';
import type { LayoutItem } from '../../src/layout/types';
import { komaToAlter } from '../../src/turkish/koma';

/** A one-measure score with the given notes (step, octave, komas) in the first voice. */
function scoreWith(notes: ReadonlyArray<readonly ['C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B', number, number]>, folk: boolean): Score {
  let score = createEmptyScore({ measures: 1 });
  if (folk) score = setScoreSignSet('folk').apply(score);
  score = structuredClone(score);
  const m0 = score.measures[0];
  score.parts[0].staves[0].measures[m0.id].voices[0].events = notes.map(([step, octave, komas]) =>
    createNote({ pitches: [createPitch(step, octave, komaToAlter(komas))], baseType: 'quarter' })
  );
  return score;
}

function items(score: Score): LayoutItem[] {
  return layoutScore(score, { width: 400 }).systems[0].items;
}

const accidentals = (list: LayoutItem[]): LayoutItem[] => list.filter((it) => it.kind === 'glyph' && (it.glyph ?? '').startsWith('accidental'));
const digits = (list: LayoutItem[]): LayoutItem[] => list.filter((it) => it.kind === 'glyph' && /^timeSig\d$/.test(it.glyph ?? '') && it.glyphScale !== undefined);

describe('M15-7b: folk signs are drawn with a digit', () => {
  it('FD1: in the folk set the tracker gives the ordinary sign and the digit, and the sign carries through the bar', () => {
    const t = new MeasureAccidentalTracker(0, undefined, 'folk');
    expect(t.processPitch(createPitch('F', 4, komaToAlter(3)))).toBe('accidentalSharp');
    expect(t.lastFolkDigit).toBe(3);
    expect(t.processPitch(createPitch('F', 4, komaToAlter(3)))).toBeNull();
    expect(t.processPitch(createPitch('B', 4, komaToAlter(-2)))).toBe('accidentalFlat');
    expect(t.lastFolkDigit).toBe(2);
    expect(t.processPitch(createPitch('C', 4, 1))).toBe('accidentalSharp');
    expect(t.lastFolkDigit).toBeUndefined();
  });

  it('FD2: a koma note of a folk score has an ordinary sharp and a small digit above it', () => {
    const list = items(scoreWith([['F', 4, 3]], true));
    const acc = accidentals(list).filter((it) => it.eventId);
    const dig = digits(list).filter((it) => it.eventId);
    expect(acc.map((it) => it.glyph)).toEqual(['accidentalSharp']);
    expect(dig.map((it) => it.glyph)).toEqual(['timeSig3']);
    expect(dig[0].eventId).toBe(acc[0].eventId);
    expect(dig[0].y).toBeLessThan(acc[0].y - 1);
    expect(dig[0].glyphScale).toBeLessThan(0.6);
  });

  it('FD3: the same note in an art-music score has no digit; 4 komas keep the AEU sign there and get a digit in the folk set', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(digits(items(scoreWith([['F', 4, 3]], false))).filter((it) => it.eventId)).toEqual([]);
    warn.mockRestore();
    const aeu = items(scoreWith([['F', 4, 4]], false));
    expect(accidentals(aeu).filter((it) => it.eventId).map((it) => it.glyph)).toEqual(['accidentalBakiyeSharp']);
    expect(digits(aeu).filter((it) => it.eventId)).toEqual([]);
    const folk = items(scoreWith([['F', 4, 4]], true));
    expect(accidentals(folk).filter((it) => it.eventId).map((it) => it.glyph)).toEqual(['accidentalSharp']);
    expect(digits(folk).filter((it) => it.eventId).map((it) => it.glyph)).toEqual(['timeSig4']);
  });

  it('FD4: a folk key signature draws the flat with its digit, and the note B needs no sign of its own', () => {
    let score = scoreWith([['B', 4, -2]], true);
    score = structuredClone(setKeyAlters(score.measures[0].id, { B: komaToAlter(-2) }, 'score').apply(score));
    const list = items(score);
    const sig = accidentals(list).filter((it) => !it.eventId);
    expect(sig.map((it) => it.glyph)).toEqual(['accidentalFlat']);
    expect(digits(list).filter((it) => !it.eventId).map((it) => it.glyph)).toEqual(['timeSig2']);
    expect(accidentals(list).filter((it) => it.eventId)).toEqual([]);
  });

  it('FD5: the command sets and clears the sign set, and the validator refuses another value', () => {
    const score = createEmptyScore({ measures: 1 });
    const folk = setScoreSignSet('folk').apply(score);
    expect(folk.meta.signSet).toBe('folk');
    expect(validateScore(folk).filter((p) => p.severity === 'error')).toEqual([]);
    expect('signSet' in setScoreSignSet(undefined).apply(folk).meta).toBe(false);
    const bad = structuredClone(folk);
    (bad.meta as { signSet?: string }).signSet = 'other';
    expect(validateScore(bad).some((p) => p.code === 'invalid-sign-set')).toBe(true);
  });

  it('FD6: switching the sign set changes the drawing of the same measures (the layout cache does not hide it)', () => {
    const aeuScore = scoreWith([['F', 4, 4]], false);
    expect(digits(items(aeuScore)).filter((it) => it.eventId)).toEqual([]);
    const folkScore = setScoreSignSet('folk').apply(aeuScore);
    expect(digits(items(folkScore)).filter((it) => it.eventId).map((it) => it.glyph)).toEqual(['timeSig4']);
    expect(digits(items(setScoreSignSet(undefined).apply(folkScore))).filter((it) => it.eventId)).toEqual([]);
  });
});
