// SPDX-License-Identifier: GPL-3.0-or-later
// M13-3c-1: the stereo position (pan) of a part: command, validation, JSON and MusicXML.
import { describe, expect, it } from 'vitest';
import { setPartPan } from '../../src/core/ensembleCommands';
import { createEmptyScore } from '../../src/core/factory';
import type { Score } from '../../src/core/model';
import { validateScore } from '../../src/core/validate';
import { deserializeScore, serializeScore } from '../../src/io/json';
import { exportMusicXml } from '../../src/io/musicxml/export';
import { importMusicXml } from '../../src/io/musicxml/import';

const ATTR = '<attributes><divisions>2</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>';
const BODY = `<measure number="1">${ATTR}<note><pitch><step>C</step><octave>4</octave></pitch><duration>8</duration><type>whole</type></note></measure>`;
const foreign = (midi: string): string =>
  `<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Flute</part-name><midi-instrument id="I1"><midi-channel>1</midi-channel>${midi}</midi-instrument></score-part></part-list><part id="P1">${BODY}</part></score-partwise>`;

describe('M13-3c-1 pan of a part', () => {
  it('PN1: setPartPan sets and changes the pan, the centre removes the field, a bad value or an unknown part changes nothing', () => {
    const score = createEmptyScore({ numMeasures: 1 });
    const id = score.parts[0].id;
    const left = setPartPan(id, -0.5).apply(score);
    expect(left.parts[0].pan).toBe(-0.5);
    expect(score.parts[0].pan).toBeUndefined();
    expect(setPartPan(id, -0.5).apply(left)).toBe(left);
    expect(setPartPan(id, 1).apply(left).parts[0].pan).toBe(1);
    expect('pan' in setPartPan(id, 0).apply(left).parts[0]).toBe(false);
    expect('pan' in setPartPan(id, undefined).apply(left).parts[0]).toBe(false);
    expect(setPartPan('missing', 0.5).apply(score)).toBe(score);
    for (const bad of [1.01, -2, Number.NaN, Number.POSITIVE_INFINITY]) expect(setPartPan(id, bad).apply(score)).toBe(score);
  });

  it('PN2: validation accepts -1..1 and reports anything else as an error', () => {
    const score = createEmptyScore({ numMeasures: 1 });
    const codes = (s: Score): string[] => validateScore(s).map((p) => p.code);
    expect(codes(score)).not.toContain('invalid-part-pan');
    for (const ok of [-1, 0, 0.3, 1]) {
      expect(codes({ ...score, parts: [{ ...score.parts[0], pan: ok }] })).not.toContain('invalid-part-pan');
    }
    for (const bad of [1.5, -1.01, Number.NaN]) {
      expect(codes({ ...score, parts: [{ ...score.parts[0], pan: bad }] })).toContain('invalid-part-pan');
    }
  });

  it('PN3: the pan is kept by the JSON file', () => {
    const base = createEmptyScore({ numMeasures: 1 });
    const panned = setPartPan(base.parts[0].id, -0.25).apply(base);
    expect(deserializeScore(serializeScore(panned)).parts[0].pan).toBe(-0.25);
    expect(deserializeScore(serializeScore(base)).parts[0].pan).toBeUndefined();
  });

  it('PN4: MusicXML writes the pan in degrees after the program, not for the centre, and reads it back', () => {
    const base = createEmptyScore({ numMeasures: 1 });
    expect(exportMusicXml(base)).not.toContain('<pan>');
    const xml = exportMusicXml(setPartPan(base.parts[0].id, -0.5).apply(base));
    expect(xml).toContain('<pan>-45</pan>');
    expect(xml.indexOf('<midi-channel>')).toBeLessThan(xml.indexOf('<pan>'));
    for (const pan of [-1, -0.5, 0.5, 1]) {
      expect(importMusicXml(exportMusicXml(setPartPan(base.parts[0].id, pan).apply(base))).score.parts[0].pan).toBeCloseTo(pan, 10);
    }
    expect(importMusicXml(exportMusicXml(base)).score.parts[0].pan).toBeUndefined();
  });

  it('PN5: a file from another program: pan beyond 90 degrees is clamped, 0 and garbage are ignored', () => {
    expect(importMusicXml(foreign('<pan>45</pan>')).score.parts[0].pan).toBeCloseTo(0.5, 10);
    expect(importMusicXml(foreign('<pan>-180</pan>')).score.parts[0].pan).toBe(-1);
    expect(importMusicXml(foreign('<pan>120</pan>')).score.parts[0].pan).toBe(1);
    for (const midi of ['', '<pan>0</pan>', '<pan>x</pan>']) expect(importMusicXml(foreign(midi)).score.parts[0].pan).toBeUndefined();
  });
});
