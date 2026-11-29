// SPDX-License-Identifier: GPL-3.0-or-later
// M9b-1: transposing instruments: the interval helpers, the presets and the model.
import { describe, expect, it } from 'vitest';
import { addPart } from '../../src/core/ensembleCommands';
import { PART_PRESETS } from '../../src/core/ensemble';
import { createEmptyScore } from '../../src/core/factory';
import { concertKeyFifths, isTransposing, keyShiftFifths, soundingOffsetSemitones, staffMeasureDef, transposeKeyFifths, writtenKeySig } from '../../src/core/transposition';
import { validateScore } from '../../src/core/validate';
import { deserializeScore, serializeScore } from '../../src/io/json';

const BB = { diatonic: -1, chromatic: -2 };
const A = { diatonic: -2, chromatic: -3 };
const F = { diatonic: -4, chromatic: -7 };
const EB = { diatonic: -5, chromatic: -9 };

describe('M9b-1: transposition helpers', () => {
  it('TR1: the key signature moves by the right number of fifths for each instrument', () => {
    expect(keyShiftFifths(BB)).toBe(2);
    expect(keyShiftFifths(A)).toBe(-3);
    expect(keyShiftFifths(F)).toBe(1);
    expect(keyShiftFifths(EB)).toBe(3);
    expect(keyShiftFifths({ diatonic: 0, chromatic: 0, octaveChange: 1 })).toBe(0);
    expect(keyShiftFifths(undefined)).toBe(0);
  });

  it('TR2: concert B-flat major (two flats) is written in C major for a B-flat clarinet, and concert A major in C for an A clarinet', () => {
    expect(transposeKeyFifths(-2, BB)).toBe(0);
    expect(transposeKeyFifths(0, BB)).toBe(2);
    expect(transposeKeyFifths(3, A)).toBe(0);
    expect(transposeKeyFifths(0, F)).toBe(1);
    expect(transposeKeyFifths(0, EB)).toBe(3);
    expect(transposeKeyFifths(4, undefined)).toBe(4);
  });

  it('TR3: a key that would need more than seven signs is respelled and the inverse brings the concert key back (or its enharmonic twin)', () => {
    expect(transposeKeyFifths(6, BB)).toBe(-4);
    expect(transposeKeyFifths(-6, A)).toBe(3);
    for (const t of [BB, A, F, EB]) {
      for (let k = -7; k <= 7; k++) {
        const w = transposeKeyFifths(k, t);
        expect(Math.abs(w)).toBeLessThanOrEqual(7);
        expect((((concertKeyFifths(w, t) - k) % 12) + 12) % 12).toBe(0);
      }
    }
  });

  it('TR4: the sounding offset is the chromatic interval plus the octave change', () => {
    expect(soundingOffsetSemitones(BB)).toBe(-2);
    expect(soundingOffsetSemitones(A)).toBe(-3);
    expect(soundingOffsetSemitones(F)).toBe(-7);
    expect(soundingOffsetSemitones(EB)).toBe(-9);
    expect(soundingOffsetSemitones({ diatonic: 0, chromatic: 0, octaveChange: 1 })).toBe(12);
    expect(soundingOffsetSemitones({ diatonic: -1, chromatic: -2, octaveChange: -1 })).toBe(-14);
    expect(soundingOffsetSemitones(undefined)).toBe(0);
    expect(isTransposing(undefined)).toBe(false);
    expect(isTransposing({ diatonic: 0, chromatic: 0 })).toBe(false);
    expect(isTransposing(BB)).toBe(true);
  });

  it('TR5: the written key of a measure for a part uses the part transposition', () => {
    expect(writtenKeySig({ transposition: BB }, { keySig: -2 })).toBe(0);
    expect(writtenKeySig({}, { keySig: -2 })).toBe(-2);
  });
});

describe('M9b-2: the measure definition of a staff', () => {
  it('TR9: a concert staff gets the same definition object, a transposing staff a stable copy with the written key', () => {
    const m = { id: 'm1', timeSig: { num: 4, den: 4 }, keySig: -2 };
    expect(staffMeasureDef(undefined, m)).toBe(m);
    expect(staffMeasureDef({ diatonic: 0, chromatic: 0, octaveChange: 1 }, m)).toBe(m);
    const d = staffMeasureDef(BB, m);
    expect(d).not.toBe(m);
    expect(d.keySig).toBe(0);
    expect(d.id).toBe('m1');
    expect(staffMeasureDef(BB, m)).toBe(d);
    expect(m.keySig).toBe(-2);
  });
});

describe('M9b-1: parts, presets and storage', () => {
  it('TR6: the transposing presets carry their interval and a new part gets its own copy', () => {
    for (const id of ['clarinetBb', 'clarinetA', 'trumpetBb', 'hornF', 'altoSax', 'tenorSax']) expect(PART_PRESETS[id].transposition).toBeDefined();
    expect(PART_PRESETS.flute.transposition).toBeUndefined();
    const score = addPart('clarinetBb').apply(createEmptyScore());
    const part = score.parts[score.parts.length - 1];
    expect(part.transposition).toEqual(BB);
    expect(part.transposition).not.toBe(PART_PRESETS.clarinetBb.transposition);
    const flute = addPart('flute').apply(score);
    expect(flute.parts[flute.parts.length - 1].transposition).toBeUndefined();
  });

  it('TR7: an invalid transposition is a validation error and a good one is not', () => {
    const score = addPart('clarinetBb').apply(createEmptyScore());
    expect(validateScore(score).filter((p) => p.severity === 'error')).toHaveLength(0);
    const bad = JSON.parse(JSON.stringify(score)) as typeof score;
    bad.parts[bad.parts.length - 1].transposition = { diatonic: 1.5, chromatic: -2 };
    expect(validateScore(bad).some((p) => p.code === 'invalid-transposition')).toBe(true);
  });

  it('TR8: the transposition survives saving and loading', () => {
    const score = addPart('tenorSax').apply(addPart('clarinetA').apply(createEmptyScore()));
    const back = deserializeScore(serializeScore(score));
    const t = back.parts.map((p) => p.transposition).filter((x) => x !== undefined);
    expect(t).toEqual([A, { diatonic: -1, chromatic: -2, octaveChange: -1 }]);
  });
});
