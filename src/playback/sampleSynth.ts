// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The seam between MiLaSi and a sample-based synthesizer (M13). The SoundFont player of the library sits behind this
 * interface (see `soundFontEngine.ts`); tests use a fake one. Every message carries the time of the audio clock at which it
 * must act ("at once" when that time has passed): the engine hands messages over a little before they are due, and the
 * synthesizer executes them on its own clock, so the timing does not depend on the main thread.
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
  /** Silences every sounding note at once, including their release, and drops what was handed over but has not happened yet. */
  allSoundOff(): void;
  /** 0..1. */
  setMasterVolume(volume: number): void;
  dispose(): void;
}
