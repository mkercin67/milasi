// SPDX-License-Identifier: GPL-3.0-or-later
// M13-3b: mute, solo and volume are heard at once while playing, and a stop leaves nothing that sounds afterwards.
import { describe, expect, it } from 'vitest';
import type { Score } from '../../src/core/model';
import { FakeEngine } from '../../src/playback/fakeEngine';
import { EMPTY_MIXER, setMuted, setSolo } from '../../src/playback/mixer';
import { Player } from '../../src/playback/player';
import type { SampleSynth } from '../../src/playback/sampleSynth';
import { LOOKAHEAD_SECONDS, SoundFontEngine, type Pump } from '../../src/playback/soundFontEngine';
import type { TriggerNote } from '../../src/playback/types';
import { buildClarinetPianoPhrase } from '../fixtures/clarinetPianoOriginal';

class FakeSynth implements SampleSynth {
  time = 0;
  log: string[] = [];
  async ready(): Promise<void> {}
  now(): number {
    return this.time;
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
  allSoundOff(): void {
    this.log.push('allSoundOff');
  }
  channelSoundOff(channel: number): void {
    this.log.push(`channelOff ${channel}`);
  }
  setMasterVolume(): void {}
  dispose(): void {}
}
const noPump: Pump = { start: () => 0, stop: () => undefined };
const note = (over: Partial<TriggerNote>): TriggerNote => ({ midi: 60, velocity: 0.7, durationSeconds: 1, midiChannel: 1, program: 73, ...over }) as TriggerNote;

/** A fake engine that behaves like the sound font engine towards the player: it drops what waits when the mixer changes. */
class LiveEngine extends FakeEngine {
  silenced: number[][] = [];
  mixerChanged(silence: readonly number[]): boolean {
    this.silenced.push([...silence]);
    const now = this.now();
    this.logs = this.logs.filter((l) => l.atSeconds <= now);
    return true;
  }
}

/** Plays for `seconds` of engine time in steps of 0.1 s, plus a little, so that no note starts exactly at the end. */
async function play(engine: FakeEngine, score: Score, seconds: number): Promise<Player> {
  const player = new Player(score, engine);
  await player.play();
  for (let t = 0; t < seconds; t += 0.1) {
    engine.advanceTime(0.1);
    player.tick();
  }
  engine.advanceTime(0.03);
  player.tick();
  return player;
}

describe('M13-3b mixer while playing', () => {
  it('ML1: a mixer change drops the notes that wait, keeps the ends of sounding notes, silences the channels and sends program and volume again', () => {
    const synth = new FakeSynth();
    const engine = new SoundFontEngine(synth, noPump);
    engine.trigger(note({ midiChannel: 1, midi: 60 }), 0.5);
    engine.trigger(note({ midiChannel: 2, midi: 64 }), 0.7);
    synth.time = 0.6;
    engine.flush();
    expect(synth.log.filter((l) => l.startsWith('on'))).toEqual(['on 1 60']);
    synth.log = [];
    expect(engine.mixerChanged([1])).toBe(true);
    expect(synth.log).toEqual(['channelOff 1']);
    synth.time = 3;
    engine.flush();
    expect(synth.log).toEqual(['channelOff 1', 'off 2 64']);
    synth.log = [];
    engine.trigger(note({ midiChannel: 2, midi: 66 }), 3.5);
    synth.time = 3.5 - LOOKAHEAD_SECONDS;
    engine.flush();
    expect(synth.log).toEqual(['cc 2 7 127', 'program 2 73', 'on 2 66']);
  });

  it('ML5: after a stop nothing that was waiting is handed to the synthesizer any more, so no note starts after Stop', () => {
    const synth = new FakeSynth();
    const engine = new SoundFontEngine(synth, noPump);
    for (let i = 0; i < 6; i++) engine.trigger(note({ midi: 60 + i }), 1 + i * 0.25);
    synth.time = 1.1;
    engine.flush();
    engine.stopAll();
    synth.log = [];
    for (let t = 1.2; t < 4; t += 0.05) {
      synth.time = t;
      engine.flush();
    }
    expect(synth.log).toEqual([]);
  });

  it('ML2: while playing, muting a part silences its channel at once, and the waiting notes of the other parts are handed out again exactly once', async () => {
    const engine = new LiveEngine({ manualClock: true });
    const score = buildClarinetPianoPhrase();
    const clarinetChannel = score.parts[0].midiChannel;
    const player = await play(engine, score, 1.0);
    const before = engine.logs.length;
    expect(before).toBeGreaterThan(0);
    player.setMixer(setMuted(EMPTY_MIXER, score.parts[0].id, true));
    expect(engine.silenced).toEqual([[clarinetChannel]]);
    for (let i = 0; i < 20; i++) {
      engine.advanceTime(0.1);
      player.tick();
    }
    const keys = engine.logs.map((l) => `${l.note.midiChannel}:${l.note.midi}:${l.atSeconds.toFixed(3)}`);
    expect(new Set(keys).size).toBe(keys.length);
    const later = engine.logs.filter((l) => l.atSeconds > 1.03 + 0.05);
    expect(later.length).toBeGreaterThan(0);
    expect(later.every((l) => l.note.midiChannel !== clarinetChannel)).toBe(true);
  });

  it('ML3: unmuting or soloing while playing also hands the waiting notes out again, without silencing anything', async () => {
    const engine = new LiveEngine({ manualClock: true });
    const score = buildClarinetPianoPhrase();
    const player = await play(engine, score, 1.0);
    player.setMixer(setSolo(EMPTY_MIXER, score.parts[1].id, true));
    expect(engine.silenced).toEqual([[score.parts[0].midiChannel]]);
    player.setMixer(EMPTY_MIXER);
    expect(engine.silenced[1]).toEqual([]);
    for (let i = 0; i < 20; i++) {
      engine.advanceTime(0.1);
      player.tick();
    }
    const keys = engine.logs.map((l) => `${l.note.midiChannel}:${l.note.midi}:${l.atSeconds.toFixed(3)}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('ML4: an engine that cannot drop what waits gets no repeated notes, and a stopped player ignores the mixer change', async () => {
    const engine = new FakeEngine({ manualClock: true });
    const score = buildClarinetPianoPhrase();
    const player = await play(engine, score, 1.0);
    const count = engine.logs.length;
    player.setMixer(setMuted(EMPTY_MIXER, score.parts[0].id, true));
    expect(engine.logs.length).toBe(count);
    player.stop();
    const live = new LiveEngine({ manualClock: true });
    const idle = new Player(score, live);
    idle.setMixer(setMuted(EMPTY_MIXER, score.parts[0].id, true));
    expect(live.silenced).toEqual([]);
  });
});
