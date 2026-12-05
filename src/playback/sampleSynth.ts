// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The seam between MiLaSi and a sample-based synthesizer (M13). The SoundFont player of the library sits behind this
 * interface (see `soundFontEngine.ts`); tests use a fake one. Every message carries the time of the audio clock at which it
 * is due. The engine hands a message over when that time has come, so a synthesizer may act on it at once and ignore the
 * time (the real one does: what it was handed with a future time could not be cancelled by a stop).
 */
export interface SampleSynth {
  /** Resolves when the synthesizer can play (the SoundFont is loaded and decoded). */
  ready(): Promise<void>;
  /** Current time of the audio clock in seconds. */
  now(): number;
  programChange(channel: number, program: number, atSeconds: number): void;
  controlChange(channel: number, controller: number, value: number, atSeconds: number): void;
  /** `velocity` 1..127. */
  noteOn(channel: number, key: number, velocity: number, atSeconds: number): void;
  noteOff(channel: number, key: number, atSeconds: number): void;
  /** Silences every sounding note at once, including their release. */
  allSoundOff(): void;
  /** Silences every sounding note of one channel at once, including its release. */
  channelSoundOff(channel: number): void;
  /** 0..1. */
  setMasterVolume(volume: number): void;
  /**
   * Optional (M15-3). The channels beyond the sixteen of MIDI that notes with a pitch of their own (koma) may use, each
   * with a bend of its own. Absent or empty: such notes sound at the nearest equal-tempered pitch.
   */
  spareChannels?(): readonly number[];
  /** Optional (M15-3). Bends one channel by `cents` (the range is two semitones up and down) at the given time. */
  pitchBend?(channel: number, cents: number, atSeconds: number): void;
  dispose(): void;
}

/** The 14-bit value of a pitch wheel for a bend in cents; the range is two semitones (200 cents) each way. */
export function pitchWheelValue(cents: number): number {
  return Math.max(0, Math.min(16383, Math.round(8192 + (cents / 200) * 8192)));
}
