// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Note groups of the ornament signs (M11-2): trill, mordent, inverted mordent, turn.
 *
 * Everything happens inside the written duration of the note, so the music after it does not move. The neighbour notes
 * are diatonic: one scale step up or down, spelled with the key signature (accidentals written earlier in the bar do
 * not change them, and the model has no accidental over the sign yet).
 */

import type { OrnamentType, Pitch, PitchStep } from '../core/model';
import { getKeySignatureAlter, type KeyAlters } from '../core/pitch';

const STEPS: readonly PitchStep[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];

/** Length of one note of a trill, mordent or inverted mordent: a 32nd note. */
export const ORNAMENT_NOTE_TICKS = 120;
/** Longest note of a turn: a 16th note. Shorter main notes give four equal parts. */
export const TURN_NOTE_TICKS = 240;
/** A turn needs at least this much time (four 64th notes). */
const TURN_MIN_TICKS = 240;

export interface OrnamentNote {
  pitch: Pitch;
  /** Offset from the start of the main note, in ticks. */
  startTick: number;
  durationTicks: number;
}

/** The scale note one step above (`dir` 1) or below (-1) the pitch, spelled by the key signature. */
export function neighbourPitch(pitch: Pitch, dir: 1 | -1, keySig: number, keyAlters?: KeyAlters): Pitch {
  let index = STEPS.indexOf(pitch.step) + dir;
  let octave = pitch.octave;
  if (index > 6) {
    index = 0;
    octave += 1;
  } else if (index < 0) {
    index = 6;
    octave -= 1;
  }
  const step = STEPS[index];
  return { step, octave, alter: getKeySignatureAlter(step, keySig, keyAlters) };
}

/**
 * The notes that replace the main note, in order, or null when the note is too short for the ornament (then the main
 * note is played as written). The last note is always the main pitch and takes the rest of the duration; the caller
 * lets it run to the end of the sounding length.
 *
 * - trill: alternation of the upper note and the main note, starting on the UPPER note (Baroque practice), always
 *   ending on the main note;
 * - mordent (lower): main, lower neighbour, main;
 * - inverted mordent (upper): main, upper neighbour, main;
 * - turn: upper, main, lower, main.
 */
export function ornamentNotes(
  main: Pitch,
  ornament: OrnamentType,
  keySig: number,
  durationTicks: number,
  keyAlters?: KeyAlters
): OrnamentNote[] | null {
  const upper = neighbourPitch(main, 1, keySig, keyAlters);
  const lower = neighbourPitch(main, -1, keySig, keyAlters);
  const unit = ORNAMENT_NOTE_TICKS;

  if (ornament === 'trill') {
    let count = Math.floor(durationTicks / unit);
    if (count % 2 === 1) count -= 1; // upper note first: an even count ends on the main note
    if (count < 2) return null;
    const notes: OrnamentNote[] = [];
    for (let i = 0; i < count; i++) {
      notes.push({ pitch: i % 2 === 0 ? upper : main, startTick: i * unit, durationTicks: unit });
    }
    notes[count - 1].durationTicks = durationTicks - (count - 1) * unit;
    return notes;
  }

  if (ornament === 'mordent' || ornament === 'invertedMordent') {
    if (durationTicks < unit * 3) return null;
    const neighbour = ornament === 'mordent' ? lower : upper;
    return [
      { pitch: main, startTick: 0, durationTicks: unit },
      { pitch: neighbour, startTick: unit, durationTicks: unit },
      { pitch: main, startTick: unit * 2, durationTicks: durationTicks - unit * 2 },
    ];
  }

  // turn
  if (durationTicks < TURN_MIN_TICKS) return null;
  const part = Math.min(TURN_NOTE_TICKS, durationTicks / 4);
  return [
    { pitch: upper, startTick: 0, durationTicks: part },
    { pitch: main, startTick: part, durationTicks: part },
    { pitch: lower, startTick: part * 2, durationTicks: part },
    { pitch: main, startTick: part * 3, durationTicks: durationTicks - part * 3 },
  ];
}
