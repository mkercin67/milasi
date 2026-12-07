// SPDX-License-Identifier: GPL-3.0-or-later
// M24: percussion clef, one-line staves and the drum sound chooser. See docs/design/m24-percussion.md.
import { describe, expect, it } from 'vitest';
import { clefMiddleLinePitch, isOneLineStaff, isValidClef } from '../../src/core/clef';
import { GM_DRUM_KEYS, TURKISH_DRUM_SUGGESTIONS, partSoundChoice } from '../../src/core/drumSounds';
import { setPartSoundChoice } from '../../src/core/ensembleCommands';
import { createEmptyScore, createNote, createPitch } from '../../src/core/factory';
import type { Score } from '../../src/core/model';
import { setStaffClef } from '../../src/core/structureCommands';
import { validateScore } from '../../src/core/validate';
import { deserializeScore, serializeScore } from '../../src/io/json';
import { exportMusicXml } from '../../src/io/musicxml/export';
import { importMusicXml } from '../../src/io/musicxml/import';
import { applyOneLineStaves } from '../../src/layout/oneLineStaff';

function oneLineScore(): Score {
  const score = structuredClone(createEmptyScore({ measures: 1 }));
  const staff = score.parts[0].staves[0];
  staff.measures[score.measures[0].id].voices[0].events = [
    createNote({ pitches: [createPitch('C', 4, 1), createPitch('E', 5, 0)], baseType: 'quarter' }),
    createNote({ pitches: [createPitch('A', 5, 0)], baseType: 'quarter' }),
  ];
  return setStaffClef(staff.id, { sign: 'P', line: 1 }).apply(score);
}

describe('M24: percussion', () => {
  it('PC1: the percussion clefs are valid, sit on the middle line and refuse an octave shift', () => {
    expect(isValidClef({ sign: 'P', line: 2 })).toBe(true);
    expect(isValidClef({ sign: 'P', line: 1 })).toBe(true);
    expect(isValidClef({ sign: 'P', line: 3 })).toBe(false);
    expect(isValidClef({ sign: 'P', line: 2, octaveShift: 1 })).toBe(false);
    expect(clefMiddleLinePitch({ sign: 'P', line: 2 })).toEqual(clefMiddleLinePitch({ sign: 'P', line: 1 }));
    expect(isOneLineStaff({ clef: { sign: 'P', line: 1 } })).toBe(true);
    expect(isOneLineStaff({ clef: { sign: 'P', line: 2 } })).toBe(false);
  });

  it('PC2: a one-line staff is drawn with every note on its line; the score keeps its pitches', () => {
    const score = oneLineScore();
    const drawn = applyOneLineStaves(score);
    const mid = clefMiddleLinePitch({ sign: 'P', line: 1 });
    const evs = drawn.parts[0].staves[0].measures[drawn.measures[0].id].voices[0].events;
    for (const ev of evs) {
      if (ev.kind !== 'note') throw new Error('note expected');
      expect(ev.pitches).toHaveLength(1);
      expect(ev.pitches[0]).toEqual(mid);
    }
    const orig = score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events[0];
    if (orig.kind !== 'note') throw new Error('note expected');
    expect(orig.pitches).toHaveLength(2);
    expect(applyOneLineStaves(createEmptyScore({ measures: 1 }))).toBeDefined();
  });

  it('PC3: a score without one-line staves is returned unchanged', () => {
    const score = createEmptyScore({ measures: 1 });
    expect(applyOneLineStaves(score)).toBe(score);
  });

  it('PC4: the sound list sets a drum key, a program or back to automatic, and refuses bad values', () => {
    const score = createEmptyScore({ measures: 1 });
    const pid = score.parts[0].id;
    const drum = setPartSoundChoice(pid, 'k:54').apply(score);
    expect(drum.parts[0].drumKey).toBe(54);
    expect(partSoundChoice(drum.parts[0])).toBe('k:54');
    const prog = setPartSoundChoice(pid, 'p:47').apply(drum);
    expect(prog.parts[0].drumKey).toBeUndefined();
    expect(prog.parts[0].sound).toBe(47);
    expect(partSoundChoice(prog.parts[0])).toBe('p:47');
    const auto = setPartSoundChoice(pid, 'auto').apply(prog);
    expect(partSoundChoice(auto.parts[0])).toBe('auto');
    expect(setPartSoundChoice(pid, 'k:200').apply(score)).toBe(score);
    expect(setPartSoundChoice(pid, 'nonsense').apply(score)).toBe(score);
    expect(setPartSoundChoice('missing', 'k:54').apply(score)).toBe(score);
  });

  it('PC5: every suggestion names a key of the list, and the choice survives JSON and validation', () => {
    const keys = new Set(GM_DRUM_KEYS.map((k) => k.key));
    expect(GM_DRUM_KEYS).toHaveLength(47);
    for (const s of TURKISH_DRUM_SUGGESTIONS) expect(keys.has(s.key)).toBe(true);
    const score = setPartSoundChoice(createEmptyScore({ measures: 1 }).parts[0].id, 'k:41').apply(createEmptyScore({ measures: 1 }));
    expect(score).toBeDefined();
    const s2 = createEmptyScore({ measures: 1 });
    const chosen = setPartSoundChoice(s2.parts[0].id, 'k:41').apply(s2);
    const back = deserializeScore(serializeScore(chosen));
    expect(back.parts[0].drumKey).toBe(41);
    expect(validateScore(back).filter((p) => p.severity === 'error')).toEqual([]);
  });

  it('PC6: the percussion clef survives a MusicXML round trip and is no longer reported as unsupported', () => {
    const score = oneLineScore();
    const xml = exportMusicXml(score);
    expect(xml).toContain('<sign>percussion</sign>');
    const res = importMusicXml(xml);
    expect(res.issues.map((i) => i.code)).not.toContain('clef-unsupported');
    expect(res.score.parts[0].staves[0].clef.sign).toBe('P');
  });

  it('PC7: staff-lines 1 makes a one-line staff on import, and a one-line staff is exported with it', () => {
    const xml = exportMusicXml(oneLineScore());
    expect(xml).toContain('<staff-lines>1</staff-lines>');
    expect(importMusicXml(xml).score.parts[0].staves[0].clef).toEqual({ sign: 'P', line: 1 });
    const five = structuredClone(createEmptyScore({ measures: 1 }));
    const fiveXml = exportMusicXml(setStaffClef(five.parts[0].staves[0].id, { sign: 'P', line: 2 }).apply(five));
    expect(fiveXml).not.toContain('<staff-lines>');
    expect(importMusicXml(fiveXml).score.parts[0].staves[0].clef).toEqual({ sign: 'P', line: 2 });
  });
});
