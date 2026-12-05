// SPDX-License-Identifier: GPL-3.0-or-later
import type { AudioEngine, TriggerNote } from './types';
import type { SoundSource } from './soundSource';

/**
 * What the sound settings show (M13-3): nothing yet, loading (with the fraction when known), ready, or the built-in
 * sounds are used because the chosen SoundFont could not be loaded (`reason` is the technical text for the log).
 */
export type SoundStatus =
  | { phase: 'idle' }
  | { phase: 'loading'; progress?: number }
  | { phase: 'ready' }
  | { phase: 'fallback'; reason: string };

/** Makes the engine of a source; `progress` is how a SoundFont reports its loading. */
export type EngineFactory = (source: SoundSource, progress: (fraction: number | undefined) => void) => AudioEngine;

/**
 * The one engine that `Player` and `PreviewPlayer` hold. It forwards everything to the engine of the chosen sound
 * source, changes that engine when the source changes, and falls back to the built-in sounds when a SoundFont cannot be
 * loaded (the choice stays as the user made it; choosing again tries again).
 */
export class SwitchableEngine implements AudioEngine {
  private inner: AudioEngine;
  private chosen: SoundSource;
  private volume = 0.8;
  private generation = 0;
  private status: SoundStatus = { phase: 'idle' };

  constructor(
    private readonly factory: EngineFactory,
    source: SoundSource,
    private readonly onStatus: (status: SoundStatus) => void = () => undefined
  ) {
    this.chosen = source;
    this.inner = this.make(source);
  }

  get source(): SoundSource {
    return this.chosen;
  }

  get currentStatus(): SoundStatus {
    return this.status;
  }

  /** Changes the sound source. Whatever sounds now is silenced; the next `ready()` loads the new sounds. */
  setSource(source: SoundSource): void {
    this.generation++;
    this.inner.stopAll();
    this.inner.dispose();
    this.chosen = source;
    this.inner = this.make(source);
    this.report({ phase: 'idle' });
  }

  async ready(): Promise<void> {
    // Already loaded: nothing to do, and no "loading" report (the play button would flash it at every press, M14b-2).
    if (this.status.phase === 'ready') return;
    const generation = this.generation;
    const inner = this.inner;
    if (this.chosen.kind !== 'builtin') this.report({ phase: 'loading' });
    try {
      await inner.ready();
    } catch (error) {
      // The source was changed while this one was loading: wait for the new one instead.
      if (generation !== this.generation) return this.ready();
      if (this.chosen.kind === 'builtin') throw error;
      this.inner.dispose();
      this.inner = this.make({ kind: 'builtin' });
      await this.inner.ready();
      this.report({ phase: 'fallback', reason: error instanceof Error ? error.message : String(error) });
      return;
    }
    if (generation !== this.generation) return this.ready();
    this.report({ phase: 'ready' });
  }

  trigger(note: TriggerNote, atSeconds: number): void {
    this.inner.trigger(note, atSeconds);
  }

  click(accent: boolean, atSeconds: number, level?: number): void {
    this.inner.click(accent, atSeconds, level);
  }

  stopAll(): void {
    this.inner.stopAll();
  }

  setVolume(v: number): void {
    this.volume = v;
    this.inner.setVolume(v);
  }

  mixerChanged(silenceChannels: readonly number[]): boolean {
    return this.inner.mixerChanged?.(silenceChannels) ?? false;
  }

  now(): number {
    return this.inner.now();
  }

  dispose(): void {
    this.inner.dispose();
    // the inner engine starts anew at the next `ready()`
    this.status = { phase: 'idle' };
  }

  private make(source: SoundSource): AudioEngine {
    const generation = this.generation;
    const engine = this.factory(source, (fraction) => {
      if (generation === this.generation) this.report({ phase: 'loading', progress: fraction });
    });
    engine.setVolume(this.volume);
    return engine;
  }

  private report(status: SoundStatus): void {
    this.status = status;
    this.onStatus(status);
  }
}
