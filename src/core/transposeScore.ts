// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Transposing a whole score by an interval (M18). An interval is a number of letter steps and a number of semitones
 * (up positive, down negative), the same pair MusicXML uses. Pitches keep their spelling logic (C up a major third is E,
 * not F flat), key signatures move by the matching number of fifths, chord symbols move with the notes.
 *
 * Koma values (M15) are kept as the deviation they are: the new alteration is the old one plus the semitones the
 * interval needs beyond the natural notes, so a koma flat stays a koma flat. When the result has no sign in the score's
 * sign set (for example 2.5 komas) the transposition is refused and says how many notes it could not write; it never
 * rounds a pitch by itself. See docs/design/m18-transpose.md.
 */
import { produce } from 'immer';
import type { Command } from './commandTypes';
import type { ChordSymbol, MeasureDef, Pitch, PitchStep, Score } from './model';
import { getPitchMidi, type KeyAlters } from './pitch';
import { keyShiftFifths } from './transposition';
import { folkSignFor, komaGlyphFor, KOMA_SEMITONES } from '../turkish/koma';

/**
 * An interval: letter steps and semitones, up positive and down negative (a major third up is 2 and 4). With `komas`
 * set (M30) the interval is counted in AEU komas (a fifth is 31, a whole tone 9) and `chromatic` is only the nearest
 * whole number of semitones, used for key signatures and chord symbols.
 */
export interface Interval {
  diatonic: number;
  chromatic: number;
  komas?: number;
}

/** The AEU koma distance of each natural note from C: whole tones are 9 komas, E-F and B-C are 4, the octave is 53. */
const AEU_NATURAL_KOMAS: Record<PitchStep, number> = { C: 0, D: 9, E: 18, F: 22, G: 31, A: 40, B: 49 };
const AEU_OCTAVE_KOMAS = 53;

/** The interval in whole semitones: the same interval for a semitone one, the nearest semitones for a koma one. */
function western(iv: Interval): Interval {
  return iv.komas === undefined ? iv : { diatonic: iv.diatonic, chromatic: Math.round(iv.komas * KOMA_SEMITONES) };
}

/** A koma interval from letter steps and komas (up positive, down negative). */
export function komaInterval(diatonic: number, komas: number): Interval {
  return { diatonic, komas, chromatic: Math.round(komas * KOMA_SEMITONES) };
}

/** The intervals of the koma dialog, upward: id `k<komas>`, the letter steps, the AEU koma count. */
const KOMA_PRESET_TABLE: ReadonlyArray<readonly [number, number]> = [
  [1, 4], [1, 5], [1, 8], [1, 9],
  [2, 13], [2, 14], [2, 17], [2, 18],
  [3, 22], [3, 26], [3, 27],
  [4, 31],
  [5, 35], [5, 36], [5, 39], [5, 40],
  [6, 44], [6, 45], [6, 48], [6, 49],
  [7, 53],
];
export const KOMA_INTERVAL_PRESETS: readonly IntervalPreset[] = KOMA_PRESET_TABLE.map(([diatonic, komas]) => ({ id: `k${komas}`, ...komaInterval(diatonic, komas) }));

export interface IntervalPreset extends Interval {
  id: string;
}

/** The intervals the dialog offers, upward; downward is the same with both numbers negated. */
export const INTERVAL_PRESETS: readonly IntervalPreset[] = [
  { id: 'm2', diatonic: 1, chromatic: 1 },
  { id: 'M2', diatonic: 1, chromatic: 2 },
  { id: 'm3', diatonic: 2, chromatic: 3 },
  { id: 'M3', diatonic: 2, chromatic: 4 },
  { id: 'P4', diatonic: 3, chromatic: 5 },
  { id: 'A4', diatonic: 3, chromatic: 6 },
  { id: 'd5', diatonic: 4, chromatic: 6 },
  { id: 'P5', diatonic: 4, chromatic: 7 },
  { id: 'm6', diatonic: 5, chromatic: 8 },
  { id: 'M6', diatonic: 5, chromatic: 9 },
  { id: 'm7', diatonic: 6, chromatic: 10 },
  { id: 'M7', diatonic: 6, chromatic: 11 },
  { id: 'P8', diatonic: 7, chromatic: 12 },
];

const STEPS: readonly PitchStep[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const STEP_SEMITONES: Record<PitchStep, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const MIN_MIDI = 21;
const MAX_MIDI = 108;

/** Snaps a value that is a whole number apart by rounding error, so ties and sign lookups stay exact. */
const snap = (x: number): number => (Math.abs(x - Math.round(x)) < 1e-9 ? Math.round(x) : x);

interface Moved {
  step: PitchStep;
  octave: number;
  alter: number;
}

/** The letter, octave and alteration of a pitch moved by the interval (no range or sign check). */
function move(step: PitchStep, octave: number, alter: number, iv: Interval): Moved {
  const index = STEPS.indexOf(step) + 7 * octave + iv.diatonic;
  const newStep = STEPS[((index % 7) + 7) % 7];
  const newOctave = Math.floor(index / 7);
  if (iv.komas !== undefined) {
    // AEU spelling (M30): count the komas between the natural notes, so a koma interval keeps its size exactly.
    // A Western sign is 4.5 komas per semitone; a result that is neither a whole koma nor a Western sign has no sign.
    const before = AEU_OCTAVE_KOMAS * octave + AEU_NATURAL_KOMAS[step];
    const after = AEU_OCTAVE_KOMAS * newOctave + AEU_NATURAL_KOMAS[newStep];
    const alterKomas = Math.round((alter / KOMA_SEMITONES) * 1e6) / 1e6;
    const movedKomas = Math.round((alterKomas + iv.komas - (after - before)) * 1e6) / 1e6;
    return { step: newStep, octave: newOctave, alter: snap((movedKomas * 2) / 9) };
  }
  const naturalBefore = 12 * octave + STEP_SEMITONES[step];
  const naturalAfter = 12 * newOctave + STEP_SEMITONES[newStep];
  return { step: newStep, octave: newOctave, alter: snap(alter + iv.chromatic - (naturalAfter - naturalBefore)) };
}

/** A pitch moved by the interval; every other field (tie, finger) stays. */
export function transposePitchByInterval(p: Pitch, iv: Interval): Pitch {
  const m = move(p.step, p.octave, p.alter, iv);
  return { ...p, step: m.step, octave: m.octave, alter: m.alter };
}

/** The key signature (fifths) after the interval; beyond seven signs it is written with the enharmonic key. */
export function transposeFifthsByInterval(fifths: number, iv: Interval): number {
  const w = western(iv);
  let f = fifths + keyShiftFifths({ diatonic: -w.diatonic, chromatic: -w.chromatic });
  if (f > 7) f -= 12;
  else if (f < -7) f += 12;
  return f;
}

/** A custom key signature (makam, folk) after the interval: every letter moves like a note, koma values stay. */
export function transposeKeyAlters(ka: KeyAlters, iv: Interval): KeyAlters {
  const out: KeyAlters = {};
  for (const step of STEPS) {
    const m = move(step, 4, ka[step] ?? 0, iv);
    if (m.alter !== 0) out[m.step] = m.alter;
  }
  return out;
}

const isWhole = (a: number): boolean => Number.isInteger(a) && a >= -2 && a <= 2;
/** True when the alteration has a sign in the sign set: a Western one (up to double) or one of the koma signs. */
function hasSign(alter: number, folk: boolean): boolean {
  if (isWhole(alter)) return true;
  return folk ? folkSignFor(alter) !== undefined : komaGlyphFor(alter) !== undefined;
}

export type TransposeProblem = 'out-of-range' | 'no-sign';

/** What stops the transposition: the first problem of each kind with the number of notes, or an empty list. */
export function transposeScoreProblems(score: Score, iv: Interval): Array<{ code: TransposeProblem; count: number }> {
  const folk = score.meta.signSet === 'folk';
  let outOfRange = 0;
  let noSign = 0;
  for (const part of score.parts) {
    if (part.drumKey !== undefined) continue;
    for (const staff of part.staves) {
      for (const m of score.measures) {
        for (const voice of staff.measures[m.id]?.voices ?? []) {
          for (const e of voice.events) {
            if (e.kind !== 'note') continue;
            for (const p of [...e.pitches, ...(e.graces ?? []).map((g) => g.pitch)]) {
              const t = transposePitchByInterval(p, iv);
              const midi = Math.round(getPitchMidi(t));
              if (midi < MIN_MIDI || midi > MAX_MIDI) outOfRange++;
              else if (hasSign(p.alter, folk) && !hasSign(t.alter, folk)) noSign++;
            }
          }
        }
      }
    }
  }
  // a custom key signature must stay writable too
  for (const m of score.measures) {
    if (!m.keyAlters) continue;
    for (const step of STEPS) {
      const before = m.keyAlters[step] ?? 0;
      const moved = move(step, 4, before, iv);
      if (hasSign(before, folk) && !hasSign(moved.alter, folk)) noSign++;
    }
  }
  const out: Array<{ code: TransposeProblem; count: number }> = [];
  if (outOfRange > 0) out.push({ code: 'out-of-range', count: outOfRange });
  if (noSign > 0) out.push({ code: 'no-sign', count: noSign });
  return out;
}

function moveRoot(r: { step: PitchStep; alter: number }, iv: Interval): { step: PitchStep; alter: number } {
  const m = move(r.step, 4, r.alter, western(iv));
  return { step: m.step, alter: m.alter };
}

function transposeChord(c: ChordSymbol, iv: Interval): ChordSymbol {
  if ('text' in c) return c;
  return { ...c, root: moveRoot(c.root, iv), ...(c.bass ? { bass: moveRoot(c.bass, iv) } : {}) };
}

/** Moves the key signature of a measure. */
function transposeMeasureKey(m: MeasureDef, iv: Interval): void {
  m.keySig = transposeFifthsByInterval(m.keySig, iv);
  if (m.keyAlters) m.keyAlters = transposeKeyAlters(m.keyAlters, iv);
}

/**
 * Transposes every pitched part of the score by the interval: notes and grace notes, key signatures of all measures
 * (custom ones too) and chord symbols. Percussion parts stay. Throws an Error naming the problem (see
 * `transposeScoreProblems`) and changes nothing when a note would leave the range or lose its sign.
 */
export function transposeScore(iv: Interval): Command {
  return {
    name: 'transposeScore',
    apply(score: Score): Score {
      const problems = transposeScoreProblems(score, iv);
      if (problems.length > 0) throw new Error(`Transpose refused: ${problems.map((p) => `${p.code} (${p.count})`).join(', ')}`);
      return produce(score, (draft) => {
        for (const m of draft.measures) transposeMeasureKey(m, iv);
        for (const part of draft.parts) {
          if (part.drumKey !== undefined) continue;
          for (const staff of part.staves) {
            for (const m of draft.measures) {
              for (const voice of staff.measures[m.id]?.voices ?? []) {
                for (const e of voice.events) {
                  if (e.chordSymbol) e.chordSymbol = transposeChord(e.chordSymbol, iv);
                  if (e.kind !== 'note') continue;
                  e.pitches = e.pitches.map((p) => transposePitchByInterval(p, iv));
                  for (const g of e.graces ?? []) g.pitch = transposePitchByInterval(g.pitch, iv);
                }
              }
            }
          }
        }
      });
    },
  };
}
