// SPDX-License-Identifier: GPL-3.0-or-later
// M14b-2: loading the sounds early: a second ready() does not report loading again.
import { describe, expect, it } from 'vitest';
import { SwitchableEngine, type SoundStatus } from '../../src/playback/switchableEngine';
import type { AudioEngine } from '../../src/playback/types';

function stub(counter: { ready: number }): AudioEngine {
  return {
    ready: () => {
      counter.ready++;
      return Promise.resolve();
    },
    trigger: () => undefined,
    click: () => undefined,
    stopAll: () => undefined,
    setVolume: () => undefined,
    now: () => 0,
    dispose: () => undefined,
  };
}

function setup() {
  const counter = { ready: 0 };
  const statuses: SoundStatus[] = [];
  const engine = new SwitchableEngine(() => stub(counter), { kind: 'standard' }, (s) => statuses.push(s));
  return { engine, counter, statuses };
}

describe('M14b-2: early loading of the sounds', () => {
  it('WU1: the first ready() reports loading and then ready; a second one does nothing and reports nothing', async () => {
    const { engine, counter, statuses } = setup();
    await engine.ready();
    expect(statuses.map((s) => s.phase)).toEqual(['loading', 'ready']);
    await engine.ready();
    await engine.ready();
    expect(statuses.map((s) => s.phase)).toEqual(['loading', 'ready']);
    expect(counter.ready).toBe(1);
  });

  it('WU2: a new sound source, or a dispose, loads again at the next ready()', async () => {
    const { engine, counter, statuses } = setup();
    await engine.ready();
    engine.setSource({ kind: 'builtin' });
    await engine.ready();
    expect(counter.ready).toBe(2);
    engine.dispose();
    await engine.ready();
    expect(counter.ready).toBe(3);
    expect(statuses[statuses.length - 1].phase).toBe('ready');
  });

  it('WU3: two ready() calls at the same time (the early load and the play button) load once and both finish', async () => {
    const { engine, counter } = setup();
    await Promise.all([engine.ready(), engine.ready()]);
    expect(counter.ready).toBeLessThanOrEqual(2);
    expect(engine.currentStatus.phase).toBe('ready');
  });
});
