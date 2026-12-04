// SPDX-License-Identifier: GPL-3.0-or-later
// M13-3b-2: the sound of a part in MusicXML (<midi-program>): export, round trip, files from other programs.
import { describe, expect, it } from 'vitest';
import { setPartSound } from '../../src/core/ensembleCommands';
import { createEmptyScore } from '../../src/core/factory';
import { autoProgram } from '../../src/core/partSound';
import { exportMusicXml } from '../../src/io/musicxml/export';
import { importMusicXml } from '../../src/io/musicxml/import';

const ATTR = '<attributes><divisions>2</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>';
const BODY = `<measure number="1">${ATTR}<note><pitch><step>C</step><octave>4</octave></pitch><duration>8</duration><type>whole</type></note></measure>`;
const foreign = (name: string, midi: string): string =>
  `<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>${name}</part-name><midi-instrument id="I1"><midi-channel>1</midi-channel>${midi}</midi-instrument></score-part></part-list><part id="P1">${BODY}</part></score-partwise>`;

describe('M13-3b-2 sound of a part in MusicXML', () => {
  it('PX1: a chosen sound is written as midi-program (one more than the program, after the channel); the automatic sound is not written', () => {
    const base = createEmptyScore({ numMeasures: 1 });
    expect(exportMusicXml(base)).not.toContain('midi-program');
    const chosen = setPartSound(base.parts[0].id, 104).apply(base);
    const xml = exportMusicXml(chosen);
    expect(xml).toContain('<midi-program>105</midi-program>');
    expect(xml.indexOf('<midi-channel>')).toBeLessThan(xml.indexOf('<midi-program>'));
    const same = setPartSound(base.parts[0].id, autoProgram(base.parts[0])).apply(base);
    expect(exportMusicXml(same)).not.toContain('midi-program');
  });

  it('PX2: the sound survives a round trip, also program 0 when the automatic sound is another one', () => {
    const base = createEmptyScore({ numMeasures: 1 });
    const auto = autoProgram(base.parts[0]);
    const other = auto === 0 ? 24 : 0;
    for (const sound of [104, other]) {
      const back = importMusicXml(exportMusicXml(setPartSound(base.parts[0].id, sound).apply(base))).score;
      expect(back.parts[0].sound).toBe(sound);
    }
    expect(importMusicXml(exportMusicXml(base)).score.parts[0].sound).toBeUndefined();
  });

  it('PX3: a file from another program keeps its sound when it differs from the automatic one, and not when it is the same', () => {
    expect(importMusicXml(foreign('Flute', '<midi-program>74</midi-program>')).score.parts[0].sound).toBeUndefined();
    expect(importMusicXml(foreign('Flute', '<midi-program>106</midi-program>')).score.parts[0].sound).toBe(105);
    expect(importMusicXml(foreign('Bağlama', '<midi-program>106</midi-program>')).score.parts[0].sound).toBe(105);
    expect(importMusicXml(foreign('Bağlama', '<midi-program>105</midi-program>')).score.parts[0].sound).toBeUndefined();
  });

  it('PX4: a midi-program that is missing or out of range is ignored', () => {
    for (const midi of ['', '<midi-program>0</midi-program>', '<midi-program>129</midi-program>', '<midi-program>x</midi-program>', '<midi-program>7.5</midi-program>']) {
      expect(importMusicXml(foreign('Flute', midi)).score.parts[0].sound).toBeUndefined();
    }
  });

  it('PX5: program 1 (the piano most programs write when nobody chose) in a file from elsewhere does not turn a flute into a piano; in a file of MiLaSi it is a real choice', () => {
    expect(importMusicXml(foreign('Flute', '<midi-program>1</midi-program>')).score.parts[0].sound).toBeUndefined();
    expect(importMusicXml(foreign('Bağlama', '<midi-program>1</midi-program>')).score.parts[0].sound).toBeUndefined();
    expect(importMusicXml(foreign('Flute', '<midi-program>1</midi-program>').replace('<part-list>', '<identification><encoding><software>custom transcription script</software></encoding></identification><part-list>')).score.parts[0].sound).toBeUndefined();
    const own = foreign('Flute', '<midi-program>1</midi-program>').replace('<part-list>', '<identification><encoding><software>MiLaSi</software></encoding></identification><part-list>');
    expect(importMusicXml(own).score.parts[0].sound).toBe(0);
    const base = createEmptyScore({ numMeasures: 1 });
    const flute = setPartSound(base.parts[0].id, 0).apply({ ...base, parts: [{ ...base.parts[0], name: 'Flute', instrument: 'flute' }] });
    expect(importMusicXml(exportMusicXml(flute)).score.parts[0].sound).toBe(0);
  });
});
