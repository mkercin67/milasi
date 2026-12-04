// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Level meters of the mixer panel (M13-3c): the level of a part follows its notes, not the audio. A note raises the
 * level to its velocity times the gain of the part, the level then falls slowly while the note sounds and quickly after
 * it ended. Pure functions of the schedule, the time and the mixer, so they work with every engine and are tested
 * without a browser.
 */
import { EMPTY_MIXER, MixerState, gainFor, isAudible } from './mixer';
import type { ScheduledNote } from './types';

/** While a note sounds its level falls like exp(-t / this). */
export const METER_DECAY_SECONDS = 0.6;
/** After the end of a note its level falls to zero in this time. */
export const METER_RELEASE_SECONDS = 0.25;

/** Level of one note (0..1 of its own velocity) `elapsed` seconds after its start. */
export function noteEnvelope(elapsed: number, durationSeconds: number): number {
  if (elapsed < 0) return 0;
  const sounding = Math.max(0, durationSeconds);
  if (elapsed <= sounding) return Math.exp(-elapsed / METER_DECAY_SECONDS);
  const left = 1 - (elapsed - sounding) / METER_RELEASE_SECONDS;
  return left <= 0 ? 0 : Math.exp(-sounding / METER_DECAY_SECONDS) * left;
}

/** The notes of a schedule, ready for fast look-ups at a time. The notes must be in order of their start. */
export interface MeterIndex {
  readonly notes: ReadonlyArray<Pick<ScheduledNote, 'partId' | 'startSeconds' | 'durationSeconds' | 'velocity'>>;
  /** The longest note, so a look-up knows how far back a note can still be heard. */
  readonly longest: number;
}

export function createMeterIndex(notes: MeterIndex['notes']): MeterIndex {
  let longest = 0;
  for (const n of notes) longest = Math.max(longest, n.durationSeconds);
  return { notes, longest };
}

export interface MeterLevels {
  /** 0..1 per part id; a part with no sounding note is 0. */
  readonly parts: ReadonlyMap<string, number>;
  /** The loudest part, 0..1. */
  readonly master: number;
}

export const NO_LEVELS: MeterLevels = { parts: new Map(), master: 0 };

/** Levels at the time `t` (seconds of the written score). A part that is muted, or not soloed, or at volume 0 shows 0. */
export function meterLevels(index: MeterIndex, t: number, mixer: MixerState = EMPTY_MIXER): MeterLevels {
  const { notes } = index;
  // First note that starts after t (binary search), then walk back while a note could still be heard.
  let low = 0;
  let high = notes.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (notes[mid].startSeconds <= t) low = mid + 1;
    else high = mid;
  }
  const reach = index.longest + METER_RELEASE_SECONDS;
  const parts = new Map<string, number>();
  for (let i = low - 1; i >= 0; i--) {
    const note = notes[i];
    if (t - note.startSeconds > reach) break;
    if (!isAudible(mixer, note.partId)) continue;
    const level = note.velocity * gainFor(mixer, note.partId) * noteEnvelope(t - note.startSeconds, note.durationSeconds);
    if (level > (parts.get(note.partId) ?? 0)) parts.set(note.partId, Math.min(1, level));
  }
  let master = 0;
  for (const level of parts.values()) master = Math.max(master, level);
  return { parts, master };
}
