// SPDX-License-Identifier: GPL-3.0-or-later
// M13-3c-2: pan of a part and level of the metronome in the engines and the player.
import { describe, expect, it } from 'vitest';
import { setPartPan } from '../../src/core/ensembleCommands';
import type { Score } from '../../src/core/model';
import { audioTriggers } from '../../src/playback/exportAudio';
import { FakeEngine } from '../../src/playback/fakeEngine';
import { onlyPanChanged, Player } from '../../src/playback/player';
import type { SampleSynth } from '../../src/playback/sampleSynth';
import { handOverAll, LOOKAHEAD_SECONDS, SoundFontEngine, type Pump } from '../../src/playback/soundFontEngine';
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
  noteOn(channel: number, key: number, velocity: number): void {
    this.log.push(`on ${channel} ${key} ${velocity}`);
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
const note = (over: Partial<TriggerNote>): TriggerNote => ({ midi: 60, velocity: 0.5, durationSeconds: 1, midiChannel: 2, program: 73, ...over }) as TriggerNote;
const pans = (log: string[]): string[] => log.filter((l) => l.startsWith('cc') && l.split(' ')[2] === '10');

class LiveEngine extends FakeEngine {
  mixerChanged(): boolean {
    const now = this.now();
    this.logs = this.logs.filter((l) => l.atSeconds <= now);
    return true;
  }
}

describe('M13-3c-2 pan and metronome level', () => {
  it('PE1: the centre sends no pan message; a pan sends controller 10 (left 1, right 127) before the program, once, and again only when it changes', () => {
    const synth = new FakeSynth();
    const engine = new SoundFontEngine(synth, noPump);
    engine.trigger(note({ midi: 60 }), 0);
    engine.trigger(note({ midi: 62, pan: -1 }), 1);
    engine.trigger(note({ midi: 64, pan: -1 }), 2);
    engine.trigger(note({ midi: 65, pan: 1 }), 3);
    engine.trigger(note({ midi: 67, pan: 0 }), 4);
    synth.time = 10;
    engine.flush();
    expect(pans(synth.log)).toEqual(['cc 2 10 1', 'cc 2 10 127', 'cc 2 10 64']);
    const first = synth.log.indexOf('cc 2 10 1');
    expect(synth.log.indexOf('on 2 62 64')).toBeGreaterThan(first);
    expect(synth.log.slice(0, 4)).toEqual(['cc 2 7 127', 'program 2 73', 'on 2 60 64', 'off 2 60']);
  });

  it('PE2: a half pan to the right is 96; two channels keep their own pan', () => {
    const synth = new FakeSynth();
    const engine = new SoundFontEngine(synth, noPump);
    engine.trigger(note({ midiChannel: 2, pan: 0.5 }), 0);
    engine.trigger(note({ midiChannel: 3, pan: -0.5 }), 0);
    synth.time = 1;
    engine.flush();
    expect(pans(synth.log)).toEqual(['cc 2 10 96', 'cc 3 10 33']);
  });

  it('PE3: after a stop or a mixer change the synthesizer keeps the pan it has, so the next note sends the centre again only if it differs', () => {
    const synth = new FakeSynth();
    const engine = new SoundFontEngine(synth, noPump);
    engine.trigger(note({ pan: -1 }), 0);
    synth.time = 0.1;
    engine.flush();
    expect(pans(synth.log)).toEqual(['cc 2 10 1']);
    engine.stopAll();
    synth.log = [];
    engine.trigger(note({ pan: -1, midi: 62 }), 1);
    synth.time = 1;
    engine.flush();
    expect(pans(synth.log)).toEqual([]);
    synth.log = [];
    engine.stopAll();
    engine.trigger(note({ midi: 64 }), 2);
    synth.time = 2;
    engine.flush();
    expect(pans(synth.log)).toEqual(['cc 2 10 64']);
  });

  it('PE4: a pan that was queued but not handed over is forgotten by a mixer change, and sent again with the next note', () => {
    const synth = new FakeSynth();
    const engine = new SoundFontEngine(synth, noPump);
    engine.trigger(note({ pan: 1 }), 5);
    synth.time = 1;
    engine.flush();
    expect(engine.mixerChanged([])).toBe(true);
    engine.trigger(note({ pan: 1, midi: 62 }), 6);
    synth.time = 6 - LOOKAHEAD_SECONDS;
    engine.flush();
    expect(pans(synth.log)).toEqual(['cc 2 10 127']);
  });

  it('PE5: the WAV export carries the pan of a part to the synthesizer', () => {
    const base = buildClarinetPianoPhrase();
    const score = setPartPan(base.parts[0].id, -1).apply(base);
    const { triggers } = audioTriggers(score);
    const clarinetChannel = score.parts[0].midiChannel;
    expect(triggers.filter((t) => t.note.midiChannel === clarinetChannel).every((t) => t.note.pan === -1)).toBe(true);
    expect(triggers.filter((t) => t.note.midiChannel !== clarinetChannel).every((t) => t.note.pan === undefined)).toBe(true);
    const synth = new FakeSynth();
    handOverAll(synth, triggers);
    expect(pans(synth.log)).toEqual([`cc ${clarinetChannel} 10 1`]);
  });

  it('PE6: the player hands the pan of the part to the engine', async () => {
    const base = buildClarinetPianoPhrase();
    const score = setPartPan(base.parts[0].id, 0.5).apply(base);
    const engine = new FakeEngine({ manualClock: true });
    const player = new Player(score, engine);
    await player.play();
    engine.advanceTime(0.2);
    player.tick();
    expect(engine.logs.filter((l) => l.note.midiChannel === score.parts[0].midiChannel).every((l) => l.note.pan === 0.5)).toBe(true);
    expect(engine.logs.filter((l) => l.note.midiChannel === score.parts[1].midiChannel).every((l) => l.note.pan === undefined)).toBe(true);
  });

  it('PE7: onlyPanChanged is true only when nothing but a pan differs', () => {
    const base = buildClarinetPianoPhrase();
    const id = base.parts[0].id;
    const panned = setPartPan(id, 0.4).apply(base);
    expect(onlyPanChanged(base, panned)).toBe(true);
    expect(onlyPanChanged(panned, setPartPan(id, 0.6).apply(panned))).toBe(true);
    expect(onlyPanChanged(base, base)).toBe(false);
    expect(onlyPanChanged(panned, setPartPan(id, 0.4).apply(panned))).toBe(false);
    const renamed: Score = { ...panned, parts: panned.parts.map((p, i) => (i === 0 ? { ...p, name: 'Other' } : p)) };
    expect(onlyPanChanged(base, renamed)).toBe(false);
    const fewer: Score = { ...panned, parts: panned.parts.slice(1) };
    expect(onlyPanChanged(base, fewer)).toBe(false);
  });

  it('PE8: changing the pan while playing does not stop playback; the waiting notes are handed out again with the new pan', async () => {
    const base = buildClarinetPianoPhrase();
    const engine = new LiveEngine({ manualClock: true });
    const player = new Player(base, engine);
    await player.play();
    for (let i = 0; i < 10; i++) {
      engine.advanceTime(0.1);
      player.tick();
    }
    const panned = setPartPan(base.parts[0].id, -1).apply(base);
    player.setScore(panned);
    expect(player.state).toBe('playing');
    for (let i = 0; i < 20; i++) {
      engine.advanceTime(0.1);
      player.tick();
    }
    const later = engine.logs.filter((l) => l.atSeconds > 1.2 && l.note.midiChannel === base.parts[0].midiChannel);
    expect(later.length).toBeGreaterThan(0);
    expect(later.every((l) => l.note.pan === -1)).toBe(true);
    const keys = engine.logs.map((l) => `${l.note.midiChannel}:${l.note.midi}:${l.atSeconds.toFixed(3)}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('PE9: a score change that is more than a pan still stops playback', async () => {
    const base = buildClarinetPianoPhrase();
    const engine = new FakeEngine({ manualClock: true });
    const player = new Player(base, engine);
    await player.play();
    player.setScore({ ...base, parts: base.parts.map((p, i) => (i === 0 ? { ...p, name: 'Other' } : p)) });
    expect(player.state).toBe('idle');
  });

  it('PE10: the metronome level goes to every click, also of the count-in; it is limited to 0..1, and 0 makes no click in the engines', async () => {
    const base = buildClarinetPianoPhrase();
    const engine = new FakeEngine({ manualClock: true });
    const player = new Player(base, engine);
    expect(player.metronomeLevel).toBe(1);
    player.setMetronomeLevel(0.4);
    player.setMetronome(true);
    player.setCountIn(1);
    await player.play();
    engine.advanceTime(0.3);
    player.tick();
    expect(engine.clickLevels.length).toBeGreaterThan(0);
    expect(engine.clickLevels.every((l) => l === 0.4)).toBe(true);
    player.setMetronomeLevel(7);
    expect(player.metronomeLevel).toBe(1);
    player.setMetronomeLevel(-1);
    expect(player.metronomeLevel).toBe(0);
    player.setMetronomeLevel(Number.NaN);
    expect(player.metronomeLevel).toBe(1);
  });

  it('PE11: the SoundFont click velocity follows the level (110 and 80 at full level); level 0 sends nothing', () => {
    const synth = new FakeSynth();
    const engine = new SoundFontEngine(synth, noPump);
    engine.click(true, 0);
    engine.click(false, 1, 0.5);
    engine.click(false, 2, 0);
    engine.click(true, 3, 0.001);
    synth.time = 10;
    engine.flush();
    expect(synth.log.filter((l) => l.startsWith('on'))).toEqual(['on 9 76 110', 'on 9 77 40', 'on 9 76 1']);
  });
});
