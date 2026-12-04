// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import type { AudioEngine, TriggerNote } from '../../src/playback/types';
import { SwitchableEngine, type SoundStatus } from '../../src/playback/switchableEngine';
import type { SoundSource } from '../../src/playback/soundSource';
import { LARGE_SOUND_FONT_BYTES, SOUND_SOURCE_KEY, looksLikeSoundFont, readSoundSource, writeSoundSource } from '../../src/playback/soundStore';

class StubEngine implements AudioEngine {
  log: string[] = [];
  volume = -1;
  disposed = false;
  constructor(
    readonly name: string,
    private readonly readyAction: () => Promise<void> = () => Promise.resolve()
  ) {}
  ready(): Promise<void> {
    this.log.push('ready');
    return this.readyAction();
  }
  trigger(_note: TriggerNote, at: number): void {
    this.log.push(`trigger ${at}`);
  }
  click(_accent: boolean, at: number): void {
    this.log.push(`click ${at}`);
  }
  stopAll(): void {
    this.log.push('stopAll');
  }
  setVolume(v: number): void {
    this.volume = v;
  }
  now(): number {
    return 1;
  }
  dispose(): void {
    this.disposed = true;
  }
}

const NOTE = { midi: 60, durationSeconds: 1, velocity: 80, partId: 'p' } as unknown as TriggerNote;

function setup(failSoundFont: boolean) {
  const made: StubEngine[] = [];
  const statuses: SoundStatus[] = [];
  const progressOf: Array<(f: number | undefined) => void> = [];
  const factory = (source: SoundSource, progress: (f: number | undefined) => void): AudioEngine => {
    progressOf.push(progress);
    const engine = new StubEngine(
      source.kind,
      source.kind !== 'builtin' && failSoundFont ? () => Promise.reject(new Error('no file')) : () => Promise.resolve()
    );
    made.push(engine);
    return engine;
  };
  const engine = new SwitchableEngine(factory, { kind: 'standard' }, (s) => statuses.push(s));
  return { engine, made, statuses, progressOf };
}

describe('M13-3 sound settings', () => {
  it('SS1: the sound source is remembered; a missing, damaged or failing storage gives the standard sound', () => {
    const values = new Map<string, string>();
    const storage = { getItem: (k: string) => values.get(k) ?? null, setItem: (k: string, v: string) => void values.set(k, v) };
    expect(readSoundSource(storage)).toEqual({ kind: 'standard' });
    writeSoundSource(storage, { kind: 'builtin' });
    expect(readSoundSource(storage)).toEqual({ kind: 'builtin' });
    writeSoundSource(storage, { kind: 'custom', name: 'my.sf2' });
    expect(readSoundSource(storage)).toEqual({ kind: 'custom', name: 'my.sf2' });
    values.set(SOUND_SOURCE_KEY, '{broken');
    expect(readSoundSource(storage)).toEqual({ kind: 'standard' });
    expect(readSoundSource(undefined)).toEqual({ kind: 'standard' });
    const failing = {
      getItem: (): string | null => {
        throw new Error('forbidden');
      },
      setItem: (): void => {
        throw new Error('full');
      },
    };
    expect(readSoundSource(failing)).toEqual({ kind: 'standard' });
    writeSoundSource(failing, { kind: 'builtin' });
    expect(LARGE_SOUND_FONT_BYTES).toBe(100 * 1024 * 1024);
  });

  it('SS2: a file is taken as a SoundFont only when it begins like SoundFont 2, SoundFont 3 or DLS', () => {
    const header = (kind: string): Uint8Array => new Uint8Array([...'RIFF', ...'\0\0\0\0', ...kind].map((c) => (typeof c === 'string' ? c.charCodeAt(0) : c)));
    expect(looksLikeSoundFont(header('sfbk'))).toBe(true);
    expect(looksLikeSoundFont(header('DLS '))).toBe(true);
    expect(looksLikeSoundFont(header('WAVE'))).toBe(false);
    expect(looksLikeSoundFont(new Uint8Array([1, 2, 3]))).toBe(false);
  });

  it('SS3: the switchable engine forwards everything, keeps the volume, and replaces the engine when the source changes', () => {
    const { engine, made } = setup(false);
    engine.setVolume(0.3);
    engine.trigger(NOTE, 2);
    engine.click(true, 3);
    expect(made[0].volume).toBe(0.3);
    expect(made[0].log).toEqual(['trigger 2', 'click 3']);
    expect(engine.now()).toBe(1);
    engine.setSource({ kind: 'builtin' });
    expect(made).toHaveLength(2);
    expect(made[0].disposed).toBe(true);
    expect(made[0].log).toContain('stopAll');
    expect(made[1].volume).toBe(0.3);
    expect(engine.source).toEqual({ kind: 'builtin' });
    engine.trigger(NOTE, 4);
    expect(made[1].log).toEqual(['trigger 4']);
  });

  it('SS4: loading is reported with its progress and ends as ready', async () => {
    const { engine, statuses, progressOf } = setup(false);
    const loading = engine.ready();
    progressOf[0](0.5);
    await loading;
    expect(statuses[0]).toEqual({ phase: 'loading' });
    expect(statuses).toContainEqual({ phase: 'loading', progress: 0.5 });
    expect(statuses[statuses.length - 1]).toEqual({ phase: 'ready' });
  });

  it('SS5: when the SoundFont cannot be loaded the built-in sounds play, one fallback is reported, and choosing again tries again', async () => {
    const { engine, made, statuses } = setup(true);
    await engine.ready();
    expect(made.map((m) => m.name)).toEqual(['standard', 'builtin']);
    expect(made[0].disposed).toBe(true);
    expect(statuses.filter((s) => s.phase === 'fallback')).toEqual([{ phase: 'fallback', reason: 'no file' }]);
    engine.trigger(NOTE, 7);
    expect(made[1].log).toContain('trigger 7');
    expect(engine.source).toEqual({ kind: 'standard' });
    await engine.ready();
    expect(made).toHaveLength(2);
    engine.setSource({ kind: 'custom', name: 'my.sf2' });
    expect(made.map((m) => m.name)).toEqual(['standard', 'builtin', 'custom']);
  });

  it('SS6: the built-in sounds have no fallback: their error is passed on', async () => {
    const factory = (): AudioEngine => new StubEngine('builtin', () => Promise.reject(new Error('no audio')));
    const engine = new SwitchableEngine(factory, { kind: 'builtin' });
    let message = '';
    try {
      await engine.ready();
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toBe('no audio');
  });

  it('SS7: when the source is changed while sounds are loading, ready waits for the new sounds', async () => {
    let finishFirst: () => void = () => undefined;
    const made: StubEngine[] = [];
    const factory = (source: SoundSource): AudioEngine => {
      const engine = new StubEngine(source.kind, made.length === 0 ? () => new Promise<void>((resolve) => (finishFirst = resolve)) : undefined);
      made.push(engine);
      return engine;
    };
    const engine = new SwitchableEngine(factory, { kind: 'standard' });
    const waiting = engine.ready();
    engine.setSource({ kind: 'builtin' });
    finishFirst();
    await waiting;
    expect(made[1].log).toContain('ready');
    expect(engine.currentStatus).toEqual({ phase: 'ready' });
  });
});
