// SPDX-License-Identifier: GPL-3.0-or-later
// M13-4: the messages of the WAV export with a SoundFont.
import { describe, expect, it } from 'vitest';
import { audioTriggers } from '../../src/playback/exportAudio';
import type { SampleSynth } from '../../src/playback/sampleSynth';
import { handOverAll, PIZZICATO_PROGRAM } from '../../src/playback/soundFontEngine';
import type { TriggerNote } from '../../src/playback/types';
import { buildClarinetPianoPhrase } from '../fixtures/clarinetPianoOriginal';

class Recorder implements SampleSynth {
  log: string[] = [];
  async ready(): Promise<void> {}
  now(): number {
    return 0;
  }
  programChange(channel: number, program: number, at: number): void {
    this.log.push(`${at.toFixed(3)} program ${channel} ${program}`);
  }
  controlChange(channel: number, controller: number, value: number, at: number): void {
    this.log.push(`${at.toFixed(3)} cc ${channel} ${controller} ${value}`);
  }
  noteOn(channel: number, key: number, velocity: number, at: number): void {
    this.log.push(`${at.toFixed(3)} on ${channel} ${key} ${velocity}`);
  }
  noteOff(channel: number, key: number, at: number): void {
    this.log.push(`${at.toFixed(3)} off ${channel} ${key}`);
  }
  allSoundOff(): void {}
  channelSoundOff(): void {}
  setMasterVolume(): void {}
  dispose(): void {}
}
const note = (over: Partial<TriggerNote>): TriggerNote => ({ midi: 60, velocity: 0.5, durationSeconds: 1, midiChannel: 2, program: 73, ...over }) as TriggerNote;

describe('M13-4 SoundFont audio export', () => {
  it('SR1: every trigger is handed over at once, each message with its own time, in time order, an end before the next start of the same key', () => {
    const synth = new Recorder();
    handOverAll(synth, [
      { note: note({ midi: 64, durationSeconds: 0.5 }), atSeconds: 1.5 },
      { note: note({ midi: 60, durationSeconds: 1 }), atSeconds: 0.5 },
      { note: note({ midi: 60, durationSeconds: 1 }), atSeconds: 1.5 },
    ]);
    expect(synth.log).toEqual([
      '0.500 cc 2 7 127',
      '0.500 program 2 73',
      '0.500 on 2 60 64',
      '1.500 off 2 60',
      '1.500 on 2 64 64',
      '1.500 on 2 60 64',
      '2.000 off 2 64',
      '2.500 off 2 60',
    ]);
  });

  it('SR2: a plucked note uses the pizzicato program and the normal program comes back; a second part keeps its own channel and program', () => {
    const synth = new Recorder();
    handOverAll(synth, [
      { note: note({ midi: 60, style: 'plucked', program: 40 }), atSeconds: 0 },
      { note: note({ midi: 62, program: 40 }), atSeconds: 2 },
      { note: note({ midi: 50, midiChannel: 3, program: 0 }), atSeconds: 0 },
    ]);
    const programs = synth.log.filter((l) => l.includes('program'));
    expect(programs).toEqual([`0.000 program 2 ${PIZZICATO_PROGRAM}`, '0.000 program 3 0', '2.000 program 2 40']);
  });

  it('SR3: the notes of a real score are all handed over with the program of their part', () => {
    const { triggers } = audioTriggers(buildClarinetPianoPhrase());
    const synth = new Recorder();
    handOverAll(synth, triggers);
    expect(synth.log.filter((l) => l.includes(' on ')).length).toBe(triggers.length);
    expect(synth.log.filter((l) => l.includes(' off ')).length).toBe(triggers.length);
    const programs = new Set(synth.log.filter((l) => l.includes('program')).map((l) => l.split(' ')[3]));
    expect(programs.has('71')).toBe(true);
    expect(programs.has('0')).toBe(true);
  });
});
