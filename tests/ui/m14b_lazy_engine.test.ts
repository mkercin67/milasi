// SPDX-License-Identifier: GPL-3.0-or-later
// M14b-3: the heavy sound code is loaded at the first ready(), not when the engine is made.
import { describe, expect, it } from 'vitest';
import { LazyEngine } from '../../src/ui/app/soundEngines';
import type { AudioEngine, TriggerNote } from '../../src/playback/types';

function stub(log: string[]): AudioEngine {
  return {
    ready: () => Promise.resolve(),
    trigger: () => log.push('trigger'),
    click: () => undefined,
    stopAll: () => undefined,
    setVolume: (v) => log.push(`volume ${v}`),
    now: () => 7,
    dispose: () => log.push('dispose'),
  };
}

const NOTE: TriggerNote = { midi: 60, detuneCents: 0, velocity: 0.8, durationSeconds: 1 };

describe('M14b-3 lazy engine', () => {
  it('LZ1: nothing is loaded before the first ready(), and a note then does nothing', async () => {
    const log: string[] = [];
    let loads = 0;
    const engine = new LazyEngine(() => {
      loads++;
      return Promise.resolve(stub(log));
    });
    engine.trigger(NOTE, 0);
    expect(engine.now()).toBe(0);
    expect(loads).toBe(0);
    await engine.ready();
    await engine.ready();
    expect(loads).toBe(1);
    engine.trigger(NOTE, 0);
    expect(log).toContain('trigger');
    expect(engine.now()).toBe(7);
  });

  it('LZ2: a volume set before loading is given to the real engine', async () => {
    const log: string[] = [];
    const engine = new LazyEngine(() => Promise.resolve(stub(log)));
    engine.setVolume(0.3);
    await engine.ready();
    expect(log).toContain('volume 0.3');
  });

  it('LZ3: a failed load can be tried again', async () => {
    const log: string[] = [];
    let loads = 0;
    const engine = new LazyEngine(() => {
      loads++;
      return loads === 1 ? Promise.reject(new Error('offline')) : Promise.resolve(stub(log));
    });
    await expect(engine.ready()).rejects.toThrow('offline');
    await engine.ready();
    expect(loads).toBe(2);
  });
});
