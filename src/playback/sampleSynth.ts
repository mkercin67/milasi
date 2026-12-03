// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The seam between MiLaSi and a sample-based synthesizer (M13). The SoundFont player of the library sits behind this
 * interface (see `soundFontEngine.ts`); tests use a fake one. Every call acts at once: the engine does the timing.
 */
export interface SampleSynth {
  /** Resolves when the synthesizer can play (the SoundFont is loaded and decoded). */
  ready(): Promise<void>;
  /** Current time of the audio clock in seconds. */
  now(): number;
  programChange(channel: number, program: number): void;
  controlChange(channel: number, controller: number, value: number): void;
  /** `velocity` 1..127. */
  noteOn(channel: number, key: number, velocity: number): void;
  noteOff(channel: number, key: number): void;
  /** Silences every sounding note at once, including their release. */
  allSoundOff(): void;
  /** 0..1. */
  setMasterVolume(volume: number): void;
  dispose(): void;
}
