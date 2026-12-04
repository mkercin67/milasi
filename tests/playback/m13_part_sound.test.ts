// SPDX-License-Identifier: GPL-3.0-or-later
// M13-3b-1: the sound of a part: Turkish names, the chosen sound, the command, the validation.
import { describe, expect, it } from 'vitest';
import { setPartSound } from '../../src/core/ensembleCommands';
import type { Score } from '../../src/core/model';
import { validateScore } from '../../src/core/validate';
import { audioTriggers } from '../../src/playback/exportAudio';
import { GM_PROGRAM_NAMES, gmProgramName } from '../../src/playback/gmNames';
import { autoProgram, gmProgram } from '../../src/playback/midiExport';
import { buildClarinetPianoPhrase } from '../fixtures/clarinetPianoOriginal';

const part = (name: string, instrument = 'default') => ({ name, instrument });

describe('M13-3b-1 sound of a part', () => {
  it('PS1: Turkish names are found, with or without their accents and in any letter case', () => {
    expect(autoProgram(part('Yan flüt'))).toBe(73);
    expect(autoProgram(part('YAN FLÜT'))).toBe(73);
    expect(autoProgram(part('flut'))).toBe(73);
    expect(autoProgram(part('Gitar'))).toBe(24);
    expect(autoProgram(part('Keman 1'))).toBe(40);
    expect(autoProgram(part('Piyano'))).toBe(0);
    expect(autoProgram(part('Bağlama'))).toBe(104);
    expect(autoProgram(part('Saz'))).toBe(104);
    expect(autoProgram(part('Neyzen'))).toBe(77);
    expect(autoProgram(part('Vokal'))).toBe(52);
    expect(autoProgram(part('Viyolonsel'))).toBe(42);
  });

  it('PS2: a short key must begin a word, and unknown names still get the sound of their family', () => {
    expect(autoProgram(part('Disney'))).toBe(0);
    expect(autoProgram(part('x', 'violin'))).toBe(40);
    expect(autoProgram(part('Alto Sax'))).toBe(65);
    expect(autoProgram(part('English Horn'))).toBe(60);
    expect(autoProgram(part('Pan Flute'))).toBe(75);
    expect(autoProgram(part('Theremin', 'clarinet'))).toBe(71);
    expect(autoProgram(part('Theremin', 'oboe'))).toBe(68);
    expect(autoProgram(part('Theremin', 'soprano'))).toBe(52);
  });

  it('PS3: a sound chosen for the part wins over the automatic one, also when it is 0', () => {
    expect(gmProgram({ ...part('Gitar'), sound: 105 })).toBe(105);
    expect(gmProgram({ ...part('Gitar'), sound: 0 })).toBe(0);
    expect(gmProgram(part('Gitar'))).toBe(24);
    expect(autoProgram({ ...part('Gitar'), sound: 105 } as { name: string; instrument: string })).toBe(24);
  });

  it('PS4: setPartSound sets and clears the sound, ignores unknown parts and bad values, and leaves the old score alone', () => {
    const score = buildClarinetPianoPhrase();
    const id = score.parts[0].id;
    const set = setPartSound(id, 104).apply(score);
    expect(set.parts[0].sound).toBe(104);
    expect(score.parts[0].sound).toBeUndefined();
    expect(setPartSound(id, 104).apply(set)).toBe(set);
    const cleared = setPartSound(id, undefined).apply(set);
    expect('sound' in cleared.parts[0]).toBe(false);
    expect(setPartSound('missing', 5).apply(score)).toBe(score);
    expect(setPartSound(id, 128).apply(score)).toBe(score);
    expect(setPartSound(id, -1).apply(score)).toBe(score);
    expect(setPartSound(id, 1.5).apply(score)).toBe(score);
  });

  it('PS5: validation accepts a program from 0 to 127 and reports anything else as an error', () => {
    const score = buildClarinetPianoPhrase();
    const codes = (s: Score): string[] => validateScore(s).map((p) => p.code);
    expect(codes(score)).not.toContain('invalid-part-sound');
    for (const ok of [0, 73, 127]) {
      const s: Score = { ...score, parts: score.parts.map((p, i) => (i === 0 ? { ...p, sound: ok } : p)) };
      expect(codes(s)).not.toContain('invalid-part-sound');
    }
    for (const bad of [128, -1, 2.5, Number.NaN]) {
      const s: Score = { ...score, parts: score.parts.map((p, i) => (i === 0 ? { ...p, sound: bad } : p)) };
      expect(codes(s)).toContain('invalid-part-sound');
    }
  });

  it('PS6: there are 128 General MIDI names, in the order of the programs', () => {
    expect(GM_PROGRAM_NAMES).toHaveLength(128);
    expect(new Set(GM_PROGRAM_NAMES).size).toBe(128);
    expect(gmProgramName(0)).toBe('Acoustic Grand Piano');
    expect(gmProgramName(73)).toBe('Flute');
    expect(gmProgramName(104)).toBe('Sitar');
    expect(gmProgramName(127)).toBe('Gunshot');
    expect(gmProgramName(128)).toBe('');
  });

  it('PS7: the notes handed to the sound engine carry the sound chosen for their part', () => {
    const score = buildClarinetPianoPhrase();
    const clarinet = score.parts[0];
    const chosen: Score = { ...score, parts: score.parts.map((p) => (p.id === clarinet.id ? { ...p, sound: 105 } : p)) };
    const { triggers } = audioTriggers(chosen);
    const programs = new Set(triggers.map((t) => t.note.program));
    expect(programs.has(105)).toBe(true);
    expect(programs.has(71)).toBe(false);
  });
});
