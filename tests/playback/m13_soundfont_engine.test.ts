// SPDX-License-Identifier: GPL-3.0-or-later
// M13-1: the engine for sampled instruments: timed queue, messages to the synthesizer, sound source setting, GM program of a part.
import { describe, expect, it } from 'vitest';
import { audioTriggers } from '../../src/playback/exportAudio';
import type { SampleSynth } from '../../src/playback/sampleSynth';
import { LOOKAHEAD_SECONDS, PIZZICATO_PROGRAM, PUMP_INTERVAL_MS, SoundFontEngine, type Pump } from '../../src/playback/soundFontEngine';
import { DEFAULT_SOUND_SOURCE, parseSoundSource, usesSoundFont } from '../../src/playback/soundSource';
import { TimedQueue } from '../../src/playback/timedQueue';
import type { TriggerNote } from '../../src/playback/types';
import { buildClarinetPianoPhrase } from '../fixtures/clarinetPianoOriginal';

class FakeSynth implements SampleSynth {
  time = 0;
  log: string[] = [];
  times: number[] = [];
  readyCalls = 0;
  disposed = false;
  master = -1;
  async ready(): Promise<void> {
    this.readyCalls++;
  }
  now(): number {
    return this.time;
  }
  programChange(channel: number, program: number, atSeconds: number): void {
    this.log.push(`program ${channel} ${program}`);
    this.times.push(atSeconds);
  }
  controlChange(channel: number, controller: number, value: number, atSeconds: number): void {
    this.log.push(`cc ${channel} ${controller} ${value}`);
    this.times.push(atSeconds);
  }
  noteOn(channel: number, key: number, velocity: number, atSeconds: number): void {
    this.log.push(`on ${channel} ${key} ${velocity}`);
    this.times.push(atSeconds);
  }
  noteOff(channel: number, key: number, atSeconds: number): void {
    this.log.push(`off ${channel} ${key}`);
    this.times.push(atSeconds);
  }
  allSoundOff(): void {
    this.log.push('allSoundOff');
  }
  channelSoundOff(channel: number): void {
    this.log.push(`channelOff ${channel}`);
  }
  setMasterVolume(volume: number): void {
    this.master = volume;
  }
  dispose(): void {
    this.disposed = true;
  }
}

class FakePump implements Pump {
  callback: (() => void) | undefined;
  starts = 0;
  stopped: unknown[] = [];
  intervalMs = 0;
  start(callback: () => void, intervalMs: number): unknown {
    this.starts++;
    this.callback = callback;
    this.intervalMs = intervalMs;
    return 'handle';
  }
  stop(handle: unknown): void {
    this.stopped.push(handle);
  }
}

const note = (extra: Partial<TriggerNote> = {}): TriggerNote => ({ midi: 72, detuneCents: 0, velocity: 0.7, durationSeconds: 0.5, midiChannel: 2, gain: 1, program: 73, ...extra });

function setup(): { synth: FakeSynth; engine: SoundFontEngine; pump: FakePump } {
  const synth = new FakeSynth();
  const pump = new FakePump();
  return { synth, pump, engine: new SoundFontEngine(synth, pump) };
}

describe('M13-1: the engine for sampled instruments', () => {
  it('SE1: the timed queue hands out what is due, by time, then priority, then order, and keeps the rest', () => {
    const q = new TimedQueue<string>();
    q.add(2, 0, 'late');
    q.add(1, 1, 'b');
    q.add(1, 0, 'a');
    q.add(1, 1, 'c');
    q.add(0.5, 3, 'first');
    expect(q.takeDue(1)).toEqual(['first', 'a', 'b', 'c']);
    expect(q.size).toBe(1);
    expect(q.takeDue(1.5)).toEqual([]);
    expect(q.takeDue(2)).toEqual(['late']);
    q.add(3, 0, 'x');
    q.clear();
    expect(q.size).toBe(0);
  });

  it('SE2: a note sends volume and program first, then note on at its time and note off after its length', () => {
    const { synth, engine } = setup();
    engine.trigger(note(), 1);
    engine.flush();
    expect(synth.log).toEqual([]);
    synth.time = 1;
    engine.flush();
    expect(synth.log).toEqual(['cc 2 7 127', 'program 2 73', 'on 2 72 89']);
    synth.time = 1.4;
    engine.flush();
    expect(synth.log).toHaveLength(3);
    synth.time = 1.5;
    engine.flush();
    expect(synth.log[3]).toBe('off 2 72');
  });

  it('SE3: program and volume are sent again only when they change on that channel', () => {
    const { synth, engine } = setup();
    engine.trigger(note(), 0);
    engine.trigger(note({ midi: 74 }), 1);
    engine.trigger(note({ midi: 76, program: 40 }), 2);
    engine.trigger(note({ midi: 77, midiChannel: 3 }), 2);
    synth.time = 10;
    engine.flush();
    expect(synth.log.filter((l) => l.startsWith('program'))).toEqual(['program 2 73', 'program 2 40', 'program 3 73']);
    expect(synth.log.filter((l) => l.startsWith('cc'))).toEqual(['cc 2 7 127', 'cc 3 7 127']);
  });

  it('SE4: a plucked note uses the pizzicato program and the next normal note gets its own program back', () => {
    const { synth, engine } = setup();
    engine.trigger(note({ midi: 60, program: 40, style: 'plucked' }), 0);
    engine.trigger(note({ midi: 62, program: 40 }), 1);
    synth.time = 5;
    engine.flush();
    expect(synth.log.filter((l) => l.startsWith('program'))).toEqual([`program 2 ${PIZZICATO_PROGRAM}`, 'program 2 40']);
  });

  it('SE5: the mixer gain of a part is the channel volume; no gain means full', () => {
    const { synth, engine } = setup();
    engine.trigger(note({ gain: 0.5 }), 0);
    engine.trigger(note({ midiChannel: 4, gain: undefined }), 0);
    engine.trigger(note({ midiChannel: 5, gain: 0 }), 0);
    synth.time = 1;
    engine.flush();
    expect(synth.log.filter((l) => l.startsWith('cc'))).toEqual(['cc 2 7 64', 'cc 4 7 127', 'cc 5 7 0']);
  });

  it('SE6: when a note ends where the next one of the same key starts, the off comes before the on', () => {
    const { synth, engine } = setup();
    engine.trigger(note({ durationSeconds: 1 }), 0);
    engine.trigger(note({ durationSeconds: 1 }), 1);
    synth.time = 1;
    engine.flush();
    const tail = synth.log.slice(-3);
    expect(tail).toEqual(['on 2 72 89', 'off 2 72', 'on 2 72 89']);
  });

  it('SE7: stopping clears what is queued, silences the synthesizer, and sends program and volume again afterwards', () => {
    const { synth, engine } = setup();
    engine.trigger(note(), 1);
    engine.stopAll();
    synth.time = 5;
    engine.flush();
    expect(synth.log).toEqual(['allSoundOff']);
    synth.log = [];
    engine.trigger(note(), 6);
    synth.time = 6;
    engine.flush();
    expect(synth.log).toEqual(['cc 2 7 127', 'program 2 73', 'on 2 72 89']);
  });

  it('SE8: the metronome click is a wood block on the percussion channel, higher for the accent', () => {
    const { synth, engine } = setup();
    engine.click(true, 0);
    engine.click(false, 1);
    synth.time = 2;
    engine.flush();
    expect(synth.log).toEqual(['on 9 76 110', 'off 9 76', 'on 9 77 80', 'off 9 77']);
  });

  it('SE9: ready waits for the synthesizer and starts the timer once; the timer hands out due events; dispose stops everything', async () => {
    const { synth, engine, pump } = setup();
    await engine.ready();
    await engine.ready();
    expect(synth.readyCalls).toBe(2);
    expect(pump.starts).toBe(1);
    expect(pump.intervalMs).toBe(PUMP_INTERVAL_MS);
    engine.trigger(note(), 0);
    synth.time = 0.01;
    pump.callback?.();
    expect(synth.log).toContain('on 2 72 89');
    engine.dispose();
    expect(pump.stopped).toEqual(['handle']);
    expect(synth.disposed).toBe(true);
    synth.log = [];
    engine.trigger(note(), 5);
    engine.click(true, 5);
    synth.time = 9;
    engine.flush();
    engine.stopAll();
    expect(synth.log).toEqual([]);
    // The app may use the engine again after it was disposed: the next ready() starts the timer anew.
    await engine.ready();
    expect(pump.starts).toBe(2);
    synth.time = 10;
    engine.trigger(note(), 10);
    pump.callback?.();
    expect(synth.log).toContain('on 2 72 89');
  });

  it('SE10: volume is limited to 0..1 and the time is the one of the synthesizer; odd channels and keys are corrected', () => {
    const { synth, engine } = setup();
    engine.setVolume(3);
    expect(synth.master).toBe(1);
    engine.setVolume(-1);
    expect(synth.master).toBe(0);
    synth.time = 7.25;
    expect(engine.now()).toBe(7.25);
    engine.trigger(note({ midiChannel: 99, midi: 200, velocity: 0 }), 0);
    synth.time = 8;
    engine.flush();
    expect(synth.log.filter((l) => l.startsWith('on'))).toEqual(['on 0 127 1']);
  });

  it('SE11: the sound source is read from stored values, falls back to the standard one, and says whether a SoundFont is needed', () => {
    expect(DEFAULT_SOUND_SOURCE).toEqual({ kind: 'standard' });
    expect(parseSoundSource({ kind: 'builtin' })).toEqual({ kind: 'builtin' });
    expect(parseSoundSource({ kind: 'custom', name: '  My font.sf3 ' })).toEqual({ kind: 'custom', name: 'My font.sf3' });
    for (const bad of [undefined, null, 'builtin', 3, {}, { kind: 'custom' }, { kind: 'custom', name: '  ' }, { kind: 'other' }]) expect(parseSoundSource(bad)).toEqual({ kind: 'standard' });
    expect(usesSoundFont({ kind: 'standard' })).toBe(true);
    expect(usesSoundFont({ kind: 'custom', name: 'a' })).toBe(true);
    expect(usesSoundFont({ kind: 'builtin' })).toBe(false);
  });

  it('SE13: events are handed over when their time has come, with their own time, and not further ahead than half a pump interval', () => {
    const { synth, engine } = setup();
    engine.trigger(note({ durationSeconds: 1 }), 1.04);
    engine.trigger(note({ midi: 74, durationSeconds: 1 }), 1.3);
    synth.time = 1;
    engine.flush();
    expect(synth.log).toEqual([]);
    synth.time = 1.04 - LOOKAHEAD_SECONDS;
    engine.flush();
    expect(synth.log).toEqual(['cc 2 7 127', 'program 2 73', 'on 2 72 89']);
    expect(synth.times).toEqual([1.04, 1.04, 1.04]);
    expect(LOOKAHEAD_SECONDS).toBeLessThanOrEqual(PUMP_INTERVAL_MS / 2000);
    synth.time = 1.25;
    engine.flush();
    expect(synth.log).toHaveLength(3);
    synth.time = 1.3;
    engine.flush();
    expect(synth.log.slice(3)).toEqual(['on 2 74 89']);
    expect(synth.times[3]).toBe(1.3);
  });

  it('SE12: the triggers of an export carry the General MIDI program of their part', () => {
    const { triggers } = audioTriggers(buildClarinetPianoPhrase());
    const programs = new Set(triggers.map((t) => t.note.program));
    expect(programs.has(71)).toBe(true);
    expect(programs.has(0)).toBe(true);
    expect(triggers.every((t) => t.note.program !== undefined)).toBe(true);
  });
});
