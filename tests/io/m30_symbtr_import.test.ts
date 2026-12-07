// SPDX-License-Identifier: GPL-3.0-or-later
// M30: koma signs of the SymbTr MusicXML files (accidental names with no alter or a wrong one). See docs/design/m30-koma-transpose.md.
import { describe, expect, it } from 'vitest';
import type { NoteEvent } from '../../src/core/model';
import { importMusicXml } from '../../src/io/musicxml/import';
import { komaToAlter, sameAlter } from '../../src/turkish/koma';

const wrap = (body: string): string =>
  `<?xml version="1.0"?><score-partwise version="3.0"><part-list><score-part id="P1"><part-name>Music</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>${body}</measure></part></score-partwise>`;
const note = (step: string, accidental: string, alter: string, marker: boolean): string =>
  `<note>${marker ? '<!--symbtr_txt_note_index 2-->' : ''}<pitch><step>${step}</step>${alter ? `<alter>${alter}</alter>` : ''}<octave>4</octave></pitch><duration>1</duration><type>quarter</type><accidental>${accidental}</accidental></note>`;
const alters = (xml: string): number[] => {
  const { score } = importMusicXml(xml);
  const events = score.measures.flatMap((m) => score.parts[0].staves[0].measures[m.id].voices[0].events);
  return (events.filter((e) => e.kind === 'note') as NoteEvent[]).map((e) => e.pitches[0].alter);
};

describe('M30: SymbTr koma signs', () => {
  it('SY1: every SymbTr accidental name gives its koma value (slash-flat 4 komas, not 1)', () => {
    const body = [note('B', 'quarter-flat', '-0.5', true), note('B', 'slash-flat', '', true), note('F', 'slash-quarter-sharp', '', true), note('F', 'quarter-sharp', '+0.5', true)].join('');
    const got = alters(wrap(body));
    const want = [-1, -4, 5, 1].map(komaToAlter);
    got.forEach((a, i) => expect(sameAlter(a, want[i])).toBe(true));
  });

  it('SY2: flat and sharp keep their alter, so the AEU tuning setting decides their sound', () => {
    expect(alters(wrap([note('B', 'flat', '-1', true), note('F', 'sharp', '+1', true)].join('')))).toEqual([-1, 1]);
  });

  it('SY3: a file that is not from SymbTr keeps the old reading (slash-flat with no alter is one koma)', () => {
    const got = alters(wrap(note('B', 'slash-flat', '', false)));
    expect(sameAlter(got[0], komaToAlter(-1))).toBe(true);
  });
});
