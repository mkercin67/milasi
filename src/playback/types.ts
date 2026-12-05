// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Type definitions for ScoreForge playback engine and schedule representation.
 */

import type { TimbreFamily } from './mixer';

export interface MidiPitch {
  midi: number;
  detuneCents: number;
}

/** How a note is played, beyond its pitch and length (M11-3). Absent = the normal bowed or blown sound. */
export type NoteStyle = 'plucked';

export interface ScheduledNote {
  eventId: string | string[];
  partId: string;
  midi: number;
  detuneCents: number;
  startSeconds: number;
  durationSeconds: number;
  velocity: number;
  midiChannel: number;
  /** Set by the text marks "pizz." and "arco" (M11-3); only on notes of string instruments. */
  style?: NoteStyle;
}

/** A piano pedal as played (M14-4): down and up times in seconds, for the notes of one part. */
export interface ScheduledPedal {
  partId: string;
  downSeconds: number;
  upSeconds: number;
}

export interface MeasureStartTime {
  measureId: string;
  startSeconds: number;
}

export interface ScheduleResult {
  notes: ScheduledNote[];
  totalSeconds: number;
  measureStarts: MeasureStartTime[];
  eventTimes: Map<string, { startSeconds: number; endSeconds: number }>;
  eventRanges?: Map<string, Array<{ startSeconds: number; endSeconds: number }>>;
  /** Piano pedals, sorted by their start; absent when the score has none (M14-4). */
  pedals?: ScheduledPedal[];
}

export interface BuildScheduleOptions {
  fromEventId?: string;
}

/** What an engine receives per note; the extra fields are optional so simple engines may ignore them. */
export interface TriggerNote {
  midi: number;
  detuneCents: number;
  velocity: number;
  durationSeconds: number;
  midiChannel?: number;
  /** Part gain 0..1 from the mixer. */
  gain?: number;
  timbre?: TimbreFamily;
  /** General MIDI program of the part (M13); sample engines use it, simple engines ignore it. */
  program?: number;
  /** Stereo position of the part, -1 (left) to 1 (right); absent: centre (M13-3c). Sample engines use it. */
  pan?: number;
  /** "plucked" for pizzicato notes; engines that do not know it play the normal sound. */
  style?: NoteStyle;
}

export interface AudioEngine {
  ready(): Promise<void>;
  trigger(note: TriggerNote, atSeconds: number): void;
  /** One metronome or count-in click (M11-4); `accent` marks the first beat of a bar. `level` 0..1 scales it (M13-3c, default 1). */
  click(accent: boolean, atSeconds: number, level?: number): void;
  stopAll(): void;
  setVolume(v: number): void;
  now(): number;
  dispose(): void;
  /**
   * Optional. The mixer changed while playing: forget the notes that still wait for their time and silence the given
   * channels (the parts that are no longer heard) now. Returns true when the waiting notes were dropped, so the player
   * must hand them out again with the new mixer; an engine that cannot do this leaves the method out (or returns false).
   */
  mixerChanged?(silenceChannels: readonly number[]): boolean;
}
