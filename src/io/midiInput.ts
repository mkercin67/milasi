// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * MIDI keyboard input (M28), the parts that need no browser: reading a MIDI message, spelling a key as a written pitch and
 * gathering keys pressed together into one chord. See docs/design/m28-midi-input.md.
 */
import type { Pitch, PitchStep } from '../core/model';

/** Keys that arrive within this time of the first one are one chord (milliseconds). */
export const CHORD_WINDOW_MS = 45;

interface MidiNoteMessage {
  type: 'on' | 'off';
  /** MIDI key 0..127 (60 = middle C). */
  key: number;
  velocity: number;
  /** MIDI channel 0..15. */
  channel: number;
}

/** A note on or note off message, or null for anything else (a note on with velocity 0 is a note off). */
export function parseMidiMessage(data: ArrayLike<number> | null | undefined): MidiNoteMessage | null {
  if (!data || data.length < 3) return null;
  const status = data[0] & 0xf0;
  const key = data[1];
  const velocity = data[2];
  if (status !== 0x90 && status !== 0x80) return null;
  if (key < 0 || key > 127) return null;
  const on = status === 0x90 && velocity > 0;
  return { type: on ? 'on' : 'off', key, velocity, channel: data[0] & 0x0f };
}

const SHARP_SPELLING: ReadonlyArray<readonly [PitchStep, number]> = [
  ['C', 0], ['C', 1], ['D', 0], ['D', 1], ['E', 0], ['F', 0], ['F', 1], ['G', 0], ['G', 1], ['A', 0], ['A', 1], ['B', 0],
];
const FLAT_SPELLING: ReadonlyArray<readonly [PitchStep, number]> = [
  ['C', 0], ['D', -1], ['D', 0], ['E', -1], ['E', 0], ['F', 0], ['G', -1], ['G', 0], ['A', -1], ['A', 0], ['B', -1], ['B', 0],
];

/**
 * The written pitch for a MIDI key. A black key is spelled with a flat in a flat key (key signature below zero) and with a sharp
 * otherwise. `shiftSemitones` is taken from the key first (a transposing staff is written that far from the sounding pitch).
 */
export function pitchFromMidiKey(key: number, keySig: number, shiftSemitones: number = 0): Pitch {
  const k = Math.round(key - shiftSemitones);
  const pc = ((k % 12) + 12) % 12;
  const [step, alter] = (keySig < 0 ? FLAT_SPELLING : SHARP_SPELLING)[pc];
  return { step, octave: Math.floor(k / 12) - 1, alter };
}

/** Gathers keys pressed within `windowMs` of the first into one sorted group (a chord, or one note). */
export class KeyGrouper {
  private pending: number[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly onGroup: (keys: number[]) => void,
    private readonly windowMs: number = CHORD_WINDOW_MS
  ) {}

  push(key: number): void {
    if (!this.pending.includes(key)) this.pending.push(key);
    if (this.timer === null) this.timer = setTimeout(() => this.flush(), this.windowMs);
  }

  flush(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    if (this.pending.length === 0) return;
    const keys = [...this.pending].sort((a, b) => a - b);
    this.pending = [];
    this.onGroup(keys);
  }

  dispose(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    this.pending = [];
  }
}
