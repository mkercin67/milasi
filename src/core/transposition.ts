// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Transposing instruments (M9b). Notes are stored as written; these helpers give the sounding pitch and the key
 * signature a transposing staff shows. This is the only place that applies a part's interval to a key.
 * See docs/design/transposing-instruments.md.
 */
import type { Id, MeasureDef, Part, Score, Transposition } from './model';
import type { KeyAlters } from './pitch';

const mod = (a: number, n: number): number => ((a % n) + n) % n;

/** True when the part sounds at another pitch than it is written. */
export function isTransposing(t: Transposition | undefined): t is Transposition {
  return t !== undefined && (t.diatonic !== 0 || t.chromatic !== 0 || (t.octaveChange ?? 0) !== 0);
}

/** Semitones to add to a written pitch to get the sounding pitch (octave change included). */
export function soundingOffsetSemitones(t: Transposition | undefined): number {
  return t ? t.chromatic + 12 * (t.octaveChange ?? 0) : 0;
}

/**
 * How many fifths the key signature moves from concert to written: the written pitch is above the sounding one by
 * (-diatonic steps, -chromatic semitones). The fifths count is the one that matches both the semitones (7 f = c mod 12)
 * and the steps (4 f = s mod 7); the smallest one wins.
 */
export function keyShiftFifths(t: Transposition | undefined): number {
  if (!t) return 0;
  const s = mod(-t.diatonic, 7);
  const c = mod(-t.chromatic, 12);
  let best = 0;
  let found = false;
  for (let f = -12; f <= 12; f++) {
    if (mod(7 * f, 12) === c && mod(4 * f, 7) === s && (!found || Math.abs(f) < Math.abs(best))) {
      best = f;
      found = true;
    }
  }
  return found ? best : 0;
}

/** The key signature (fifths) a staff of this transposition shows for a concert key; beyond seven signs it is respelled. */
export function transposeKeyFifths(concertFifths: number, t: Transposition | undefined): number {
  let f = concertFifths + keyShiftFifths(t);
  if (f > 7) f -= 12;
  else if (f < -7) f += 12;
  return f;
}

/** The written key signature of a measure for a part. */
export function writtenKeySig(part: Pick<Part, 'transposition'>, measure: Pick<MeasureDef, 'keySig'>): number {
  return transposeKeyFifths(measure.keySig, part.transposition);
}

/** The concert key for a key written for this transposition (the inverse of transposeKeyFifths). */
export function concertKeyFifths(writtenFifths: number, t: Transposition | undefined): number {
  let f = writtenFifths - keyShiftFifths(t);
  if (f > 7) f -= 12;
  else if (f < -7) f += 12;
  return f;
}

/** Problems of a transposition value; empty when it is usable. */
export function transpositionProblems(t: Transposition): string[] {
  const out: string[] = [];
  if (!Number.isInteger(t.diatonic) || Math.abs(t.diatonic) > 48) out.push('diatonic');
  if (!Number.isInteger(t.chromatic) || Math.abs(t.chromatic) > 48) out.push('chromatic');
  if (t.octaveChange !== undefined && (!Number.isInteger(t.octaveChange) || Math.abs(t.octaveChange) > 3)) out.push('octaveChange');
  return out;
}

const derivedDefs = new WeakMap<MeasureDef, Map<number, MeasureDef>>();

/**
 * The measure definition a staff of this transposition is laid out and edited against: the same object when the key
 * does not change (concert pitch or a transposition without a key shift), otherwise a stable copy whose `keySig` is the
 * written key. Everything but `keySig` is shared with the concert definition.
 */
export function staffMeasureDef(t: Transposition | undefined, m: MeasureDef): MeasureDef {
  if (!isTransposing(t)) return m;
  const written = transposeKeyFifths(m.keySig, t);
  if (written === m.keySig) return m;
  let byKey = derivedDefs.get(m);
  if (!byKey) {
    byKey = new Map();
    derivedDefs.set(m, byKey);
  }
  let d = byKey.get(written);
  if (!d) {
    d = { ...m, keySig: written };
    // A custom signature (M15-5) is written for concert pitch; a transposing staff shows the fifths of its own key.
    delete d.keyAlters;
    byKey.set(written, d);
  }
  return d;
}

/**
 * The key signature a staff shows at a measure: its part's written key. Every note-entry path (typed, clicked,
 * ghost note, drag, grace) must take its key from here, never from `MeasureDef.keySig` directly (that is the concert key).
 * A missing staff or measure falls back to the first measure and the concert key.
 */
export function staffKeySig(score: Score, staffId: Id | undefined | null, measureId?: Id | null): number {
  const measure = score.measures.find((m) => m.id === measureId) ?? score.measures[0];
  if (!measure) return 0;
  const part = score.parts.find((p) => p.staves.some((s) => s.id === staffId));
  return part ? writtenKeySig(part, measure) : measure.keySig;
}

/** The custom key signature (M15-5) of a measure for a staff; none for a transposing staff, which shows its own fifths. */
export function staffKeyAlters(score: Score, staffId: Id | undefined | null, measureId?: Id | null): KeyAlters | undefined {
  const measure = score.measures.find((m) => m.id === measureId) ?? score.measures[0];
  const part = score.parts.find((p) => p.staves.some((s) => s.id === staffId));
  return measure && !isTransposing(part?.transposition) ? measure.keyAlters : undefined;
}

/** The semitones a staff sounds above its written pitch (0 for an unknown staff or a concert instrument). */
export function staffSoundingOffset(score: Score, staffId: Id | undefined | null): number {
  const part = score.parts.find((p) => p.staves.some((s) => s.id === staffId));
  return part ? soundingOffsetSemitones(part.transposition) : 0;
}
