// SPDX-License-Identifier: GPL-3.0-or-later
// M15-3: notes off the equal-tempered pitch (the Turkish koma) sound on a spare channel with a bend of their own.
import { describe, expect, it } from 'vitest';
import { komaToAlter } from '../../src/turkish/koma';
import { pitchToMidi } from '../../src/playback/pitch';
import { pitchWheelValue, type SampleSynth } from '../../src/playback/sampleSynth';
import { SoundFontEngine, handOverAll, type Pump } from '../../src/playback/soundFontEngine';
import type { TriggerNote } from '../../src/playback/types';

class FakeSynth implements SampleSynth {
  log: string[] = [];
  spares: number[];
  constructor(spares: number[] | null = [16, 17]) {
    this.spares = spares ?? [];
    if (!spares) (this as { spareChannels?: unknown }).spareChannels = undefined;
  }
  async ready(): Promise<void> {}
  now(): number {
    return 0;
  }
  spareChannels(): readonly number[] {
    return this.spares;
  }
  pitchBend(channel: number, cents: number): void {
    this.log.push(`bend ${channel} ${cents}`);
  }
  programChange(channel: number, program: number): void {
    this.log.push(`program ${channel} ${program}`);
  }
  controlChange(channel: number, controller: number, value: number): void {
    this.log.push(`cc ${channel} ${controller} ${value}`);
  }
  noteOn(channel: number, key: number): void {
    this.log.push(`on ${channel} ${key}`);
  }
  noteOff(channel: number, key: number): void {
    this.log.push(`off ${channel} ${key}`);
  }
  allSoundOff(): void {}
  channelSoundOff(channel: number): void {
    this.log.push(`channelOff ${channel}`);
  }
  setMasterVolume(): void {}
  dispose(): void {}
}

const NO_PUMP: Pump = { start: () => 'h', stop: () => undefined };
const note = (extra: Partial<TriggerNote> = {}): TriggerNote => ({ midi: 60, detuneCents: 0, velocity: 0.7, durationSeconds: 0.5, midiChannel: 2, gain: 1, program: 73, ...extra });

function play(synth: FakeSynth, notes: Array<[TriggerNote, number]>): SoundFontEngine {
  const engine = new SoundFontEngine(synth, NO_PUMP);
  for (const [n, at] of notes) engine.trigger(n, at);
  // Everything is due: flush at a time far ahead by giving the synthesizer a late clock.
  (synth as { now: () => number }).now = () => 1000;
  engine.flush();
  return engine;
}

describe('M15-3 koma notes on the SoundFont engine', () => {
  it('KP1: a note 89 cents above its key sounds on the next key, bent 11 cents down, on a spare channel, the bend before the note', () => {
    const synth = new FakeSynth();
    play(synth, [[note({ detuneCents: 89 }), 0]]);
    const bend = synth.log.indexOf('bend 16 -11');
    const on = synth.log.indexOf('on 16 61');
    expect(bend).toBeGreaterThanOrEqual(0);
    expect(on).toBeGreaterThan(bend);
    expect(synth.log.some((l) => l.startsWith('on 2 '))).toBe(false);
    expect(synth.log).toContain('program 16 73');
  });

  it('KP2: a note 40 cents above its key keeps the key and is bent 40 cents up', () => {
    const synth = new FakeSynth();
    play(synth, [[note({ detuneCents: 40 }), 0]]);
    expect(synth.log).toContain('bend 16 40');
    expect(synth.log).toContain('on 16 60');
  });

  it('KP3: a note with no detune, or under 2 cents, stays on its own channel with no bend', () => {
    const synth = new FakeSynth();
    play(synth, [[note(), 0], [note({ detuneCents: 1 }), 1]]);
    expect(synth.log.filter((l) => l.startsWith('bend'))).toEqual([]);
    expect(synth.log.filter((l) => l.startsWith('on '))).toEqual(['on 2 60', 'on 2 60']);
  });

  it('KP4: two koma notes that sound together use two spare channels; a later one reuses the first', () => {
    const synth = new FakeSynth();
    play(synth, [
      [note({ detuneCents: 20 }), 0],
      [note({ detuneCents: 30, midi: 64 }), 0.1],
      [note({ detuneCents: 50, midi: 67 }), 5],
    ]);
    const ons = synth.log.filter((l) => l.startsWith('on '));
    expect(ons).toEqual(['on 16 60', 'on 17 64', 'on 16 67']);
  });

  it('KP5: with no spare channel left the note sounds at the nearest key on its own channel, with no bend', () => {
    const synth = new FakeSynth([16]);
    play(synth, [
      [note({ detuneCents: 20 }), 0],
      [note({ detuneCents: 30, midi: 64 }), 0.1],
    ]);
    expect(synth.log.filter((l) => l.startsWith('on '))).toEqual(['on 16 60', 'on 2 64']);
    expect(synth.log.filter((l) => l.startsWith('bend'))).toEqual(['bend 16 20']);
  });

  it('KP6: a synthesizer with no spare channels plays koma notes at the nearest key', () => {
    const synth = new FakeSynth(null);
    play(synth, [[note({ detuneCents: 89 }), 0]]);
    expect(synth.log.filter((l) => l.startsWith('on '))).toEqual(['on 2 61']);
    expect(synth.log.some((l) => l.startsWith('bend'))).toBe(false);
  });

  it('KP7: muting a part silences its spare channel too', () => {
    const synth = new FakeSynth();
    const engine = play(synth, [[note({ detuneCents: 20, durationSeconds: 10 }), 0]]);
    (synth as { now: () => number }).now = () => 1;
    engine.mixerChanged([2]);
    expect(synth.log).toContain('channelOff 2');
    expect(synth.log).toContain('channelOff 16');
  });

  it('KP8: the bend value is 8192 at no bend and spans two semitones each way', () => {
    expect(pitchWheelValue(0)).toBe(8192);
    expect(pitchWheelValue(200)).toBe(16383);
    expect(pitchWheelValue(-200)).toBe(0);
    expect(pitchWheelValue(-11)).toBe(7741);
  });

  it('KP9: the file export hands over the same bends (handOverAll)', () => {
    const synth = new FakeSynth();
    handOverAll(synth, [{ note: note({ detuneCents: pitchToMidi({ step: 'C', octave: 4, alter: komaToAlter(4) }).detuneCents }), atSeconds: 0 }]);
    expect(synth.log).toContain('bend 16 -11');
    expect(synth.log).toContain('on 16 61');
  });
});
