// SPDX-License-Identifier: GPL-3.0-or-later
import type { AudioEngine, SoundSource, TriggerNote } from '../../playback';
import type { AudioTrigger } from '../../playback/exportAudio';
import type { SoundFontStore } from '../../playback/soundStore';

/**
 * An engine whose real parts (Tone.js, the SoundFont synthesizer) are loaded at the first `ready()` (M14b-3), so the
 * editor starts without them. Before that the notes cannot sound, which cannot happen: the player waits for `ready()`.
 */
export class LazyEngine implements AudioEngine {
  private inner: AudioEngine | undefined;
  private loading: Promise<AudioEngine> | undefined;
  private volume = 0.8;
  private disposed = false;

  constructor(private readonly load: () => Promise<AudioEngine>) {}

  async ready(): Promise<void> {
    this.loading ??= this.load().then((engine) => {
      engine.setVolume(this.volume);
      if (this.disposed) engine.dispose();
      this.inner = engine;
      return engine;
    });
    try {
      await (await this.loading).ready();
    } catch (error) {
      // A failed load may be tried again at the next `ready()` (the network may be back).
      if (!this.inner) this.loading = undefined;
      throw error;
    }
  }

  trigger(note: TriggerNote, atSeconds: number): void {
    this.inner?.trigger(note, atSeconds);
  }

  click(accent: boolean, atSeconds: number, level?: number): void {
    this.inner?.click(accent, atSeconds, level);
  }

  stopAll(): void {
    this.inner?.stopAll();
  }

  setVolume(v: number): void {
    this.volume = v;
    this.inner?.setVolume(v);
  }

  mixerChanged(silenceChannels: readonly number[]): boolean {
    return this.inner?.mixerChanged?.(silenceChannels) ?? false;
  }

  now(): number {
    return this.inner?.now() ?? 0;
  }

  dispose(): void {
    this.disposed = true;
    this.inner?.dispose();
  }
}

/** Makes the engine of a sound source: sampled sounds from a SoundFont, or the built-in synth (loaded when first needed). */
export function createSoundEngine(
  source: SoundSource,
  progress: (fraction: number | undefined) => void,
  store: SoundFontStore
): AudioEngine {
  return new LazyEngine(async () => (await import('./soundEnginesImpl')).createRealEngine(source, progress, store));
}

/** Renders the notes of an audio export with the chosen sounds (M13-4); the sound code is loaded when first needed. */
export async function renderExportAudio(
  triggers: readonly AudioTrigger[],
  totalSeconds: number,
  source: SoundSource,
  store: SoundFontStore
): Promise<{ channels: Float32Array[]; sampleRate: number; fellBack: boolean }> {
  return (await import('./soundEnginesImpl')).renderExportAudioNow(triggers, totalSeconds, source, store);
}
