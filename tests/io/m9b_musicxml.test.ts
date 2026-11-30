// SPDX-License-Identifier: GPL-3.0-or-later
// M9b-5: MusicXML carries the transposition of a part (<transpose>) and its written key.
import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { setKeySignature } from '../../src/core/commands';
import { addPart } from '../../src/core/ensembleCommands';
import { createEmptyScore, createNote, createPitch } from '../../src/core/factory';
import type { Score } from '../../src/core/model';
import { exportMusicXml } from '../../src/io/musicxml/export';
import { importMusicXml } from '../../src/io/musicxml/import';

/** 0 piano, 1 clarinet in B-flat, 2 tenor sax, in concert B-flat major, a written C5 in every part. */
function build(): Score {
  let score = createEmptyScore({ numMeasures: 2 });
  score = addPart('clarinetBb').apply(score);
  score = addPart('tenorSax').apply(score);
  for (const m of score.measures) score = setKeySignature(m.id, -2).apply(score);
  return produce(score, (d) => {
    for (const part of d.parts) {
      part.staves[0].measures[d.measures[0].id].voices[0].events = [createNote({ pitches: [createPitch('C', 5, 0)], baseType: 'whole' })];
    }
  });
}

/** The text of one <part> of the exported file. */
const partText = (xml: string, index: number): string => xml.split('<part ').slice(1)[index];
const fifthsOf = (text: string): string[] => [...text.matchAll(/<fifths>(-?\d+)<\/fifths>/g)].map((m) => m[1]);

describe('M9b-5: transposition in MusicXML', () => {
  it('TX1: the export writes <transpose> for a transposing part, with its written key', () => {
    const xml = exportMusicXml(build());
    expect(partText(xml, 0)).not.toContain('<transpose>');
    expect(fifthsOf(partText(xml, 0))).toEqual(['-2']);
    expect(partText(xml, 1)).toMatch(/<transpose>\s*<diatonic>-1<\/diatonic>\s*<chromatic>-2<\/chromatic>\s*<\/transpose>/);
    expect(fifthsOf(partText(xml, 1))).toEqual(['0']);
    expect(partText(xml, 2)).toContain('<octave-change>-1</octave-change>');
  });

  it('TX2: a round trip keeps the transposition, the concert key and the written notes', () => {
    const score = build();
    const back = importMusicXml(exportMusicXml(score));
    expect(back.issues.map((i) => i.code)).not.toContain('transposing-part');
    expect(back.score.parts.map((p) => p.transposition)).toEqual(score.parts.map((p) => p.transposition));
    expect(back.score.measures.map((m) => m.keySig)).toEqual([-2, -2]);
    const note = back.score.parts[1].staves[0].measures[back.score.measures[0].id].voices[0].events[0];
    const p = note.kind === 'note' ? note.pitches[0] : undefined;
    expect([p?.step, p?.octave, p?.alter]).toEqual(['C', 5, 0]);
  });

  it('TX3: a file with only a transposing part gets the concert key by moving the written key back', () => {
    const xml = `<?xml version="1.0"?><score-partwise><part-list><score-part id="P1"><part-name>Clarinet</part-name></score-part></part-list>
<part id="P1"><measure number="1"><attributes><divisions>1</divisions><key><fifths>2</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time>
<clef><sign>G</sign><line>2</line></clef><transpose><diatonic>-1</diatonic><chromatic>-2</chromatic></transpose></attributes>
<note><pitch><step>D</step><octave>5</octave></pitch><duration>4</duration><type>whole</type></note></measure></part></score-partwise>`;
    const r = importMusicXml(xml);
    expect(r.score.measures[0].keySig).toBe(0);
    expect(r.score.parts[0].transposition).toEqual({ diatonic: -1, chromatic: -2 });
  });

  it('TX4: the concert key comes from a concert part even when a transposing part is first', () => {
    const part = (id: string, fifths: number, transpose: string): string =>
      `<part id="${id}"><measure number="1"><attributes><divisions>1</divisions><key><fifths>${fifths}</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef>${transpose}</attributes>
<note><rest/><duration>4</duration></note></measure></part>`;
    const xml = `<?xml version="1.0"?><score-partwise><part-list><score-part id="P1"><part-name>Clarinet</part-name></score-part><score-part id="P2"><part-name>Flute</part-name></score-part></part-list>${part('P1', 0, '<transpose><diatonic>-1</diatonic><chromatic>-2</chromatic></transpose>')}${part('P2', -2, '')}</score-partwise>`;
    const r = importMusicXml(xml);
    expect(r.score.measures[0].keySig).toBe(-2);
    expect(r.score.parts[0].transposition).toBeDefined();
    expect(r.score.parts[1].transposition).toBeUndefined();
  });

  it('TX5: a transposition with an impossible interval is reported and the part is read as written', () => {
    const xml = `<?xml version="1.0"?><score-partwise><part-list><score-part id="P1"><part-name>X</part-name></score-part></part-list>
<part id="P1"><measure number="1"><attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef><transpose><diatonic>-1</diatonic><chromatic>-99</chromatic></transpose></attributes>
<note><rest/><duration>4</duration></note></measure></part></score-partwise>`;
    const r = importMusicXml(xml);
    expect(r.issues.map((i) => i.code)).toContain('transposing-part');
    expect(r.score.parts[0].transposition).toBeUndefined();
  });
});
