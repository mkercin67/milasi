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
  dispose(): void;
}
