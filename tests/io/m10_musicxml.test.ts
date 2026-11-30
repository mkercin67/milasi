// SPDX-License-Identifier: GPL-3.0-or-later
// M10-4: text marks, rehearsal marks and bowing in MusicXML: export, round trip and import of files from other programs.
import { describe, expect, it } from 'vitest';
import { setRehearsal } from '../../src/core/commands';
import { createEmptyScore, createNote, createPitch, createRest } from '../../src/core/factory';
import type { NoteEvent, Score, ScoreEvent, TextMark } from '../../src/core/model';
import { setTextMarks, toggleBowing } from '../../src/core/notationCommands';
import { exportMusicXml } from '../../src/io/musicxml/export';
import { importMusicXml } from '../../src/io/musicxml/import';

const mark = (text: string, extra: Partial<TextMark> = {}): TextMark => ({ text, style: 'expression', placement: 'above', ...extra });
const eventsOf = (s: Score, m: number): ScoreEvent[] => s.parts[0].staves[0].measures[s.measures[m].id].voices[0].events;

/** Two measures: C D E F, then a whole rest; marks on the notes, the rest and the measures. */
function marked(): Score {
  let score = createEmptyScore({ numMeasures: 2 });
  const notes = (['C', 'D', 'E', 'F'] as const).map((s) => createNote({ pitches: [createPitch(s, 5, 0)], baseType: 'quarter' }));
  const rest = createRest({ baseType: 'whole' });
  score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = notes;
  score.parts[0].staves[0].measures[score.measures[1].id].voices[0].events = [rest];
  score = setTextMarks(notes[0].id, [mark('dolce'), mark('poco a poco cresc.', { placement: 'below' })]).apply(score);
  score = setTextMarks(notes[2].id, [mark('pizz.', { style: 'technique' })]).apply(score);
  score = setTextMarks(notes[3].id, [mark('Allegro', { style: 'plain' })]).apply(score);
  score = setTextMarks(rest.id, [mark('rit.')]).apply(score);
  score = toggleBowing(notes[1].id, 'down').apply(score);
  score = toggleBowing(notes[2].id, 'up').apply(score);
  score = setRehearsal(score.measures[0].id, 'A').apply(score);
  score = setRehearsal(score.measures[1].id, 'Giriş · B').apply(score);
  return score;
}

const wrap = (body: string): string =>
  `<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Test</part-name></score-part></part-list><part id="P1">${body}</part></score-partwise>`;
const ATTR = '<attributes><divisions>2</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>';
const note = (step: string, dur: number, type: string, extra = ''): string => `<note><pitch><step>${step}</step><octave>4</octave></pitch><duration>${dur}</duration><type>${type}</type>${extra}</note>`;
const words = (text: string, attrs = '', placement = 'above'): string => `<direction placement="${placement}"><direction-type><words${attrs}>${text}</words></direction-type></direction>`;

describe('M10-4: text marks, rehearsal marks and bowing in MusicXML', () => {
  it('MX1: the export writes words with the style as font attributes, boxed rehearsal marks and down-bow and up-bow', () => {
    const xml = exportMusicXml(marked()).replace(/>\s+</g, '><');
    expect(xml).toContain('<words font-style="italic">dolce</words>');
    expect(xml).toContain('<direction placement="below"><direction-type><words font-style="italic">poco a poco cresc.</words>');
    expect(xml).toContain('<words font-style="italic" font-weight="bold">pizz.</words>');
    expect(xml).toContain('<words font-style="normal">Allegro</words>');
    expect(xml).toContain('<rehearsal enclosure="rectangle">A</rehearsal>');
    expect(xml).toContain('<rehearsal enclosure="rectangle">Giriş · B</rehearsal>');
    expect(xml).toContain('<technical><down-bow/></technical>');
    expect(xml).toContain('<technical><up-bow/></technical>');
  });

  it('MX2: export then import gives back the same text marks, bowing and rehearsal marks, and a second export is identical', () => {
    const original = marked();
    const first = exportMusicXml(original);
    const { score, issues } = importMusicXml(first);
    const a = eventsOf(original, 0).map((e) => [e.texts, e.kind === 'note' ? e.bowing : undefined]);
    const b = eventsOf(score, 0).map((e) => [e.texts, e.kind === 'note' ? e.bowing : undefined]);
    expect(b).toEqual(a);
    expect(eventsOf(score, 1)[0].texts).toEqual([mark('rit.')]);
    expect(score.measures.map((m) => m.rehearsal)).toEqual(['A', 'Giriş · B']);
    expect(issues.map((i) => i.code)).toEqual([]);
    expect(exportMusicXml(score).replace(/id="[^"]*"/g, '')).toBe(first.replace(/id="[^"]*"/g, ''));
  });

  it('MX3: words from other programs: no font attributes is an expression, upright is plain, below stays below, several words stack', () => {
    const body = `<measure number="1">${ATTR}${words('dolce')}${words('Fine', ' font-style="normal"', 'below')}${words('legato')}${note('C', 8, 'whole')}</measure>`;
    const { score, issues } = importMusicXml(wrap(body));
    expect(eventsOf(score, 0)[0].texts).toEqual([mark('dolce'), mark('Fine', { style: 'plain', placement: 'below' }), mark('legato')]);
    expect(issues.map((i) => i.code)).not.toContain('text-expressions');
  });

  it('MX4: a word reaches the next event of its staff at or after its position, even a rest', () => {
    const body = `<measure number="1">${ATTR}${note('C', 2, 'quarter')}${words('rit.')}<note><rest/><duration>2</duration><type>quarter</type></note>${note('D', 4, 'half')}</measure>`;
    const { score } = importMusicXml(wrap(body));
    const ev = eventsOf(score, 0);
    expect(ev[0].texts).toBeUndefined();
    expect(ev[1].kind).toBe('rest');
    expect(ev[1].texts).toEqual([mark('rit.')]);
  });

  it('MX5: too much text is reported and never lost silently: more than four marks, none left after the last note, over 64 characters', () => {
    const five = ['a', 'b', 'c', 'd', 'e'].map((w) => words(w)).join('');
    const long = 'x'.repeat(70);
    const body = `<measure number="1">${ATTR}${five}${words(long)}${note('C', 8, 'whole')}${words('end')}</measure>`;
    const { score, issues } = importMusicXml(wrap(body));
    const texts = (eventsOf(score, 0)[0] as NoteEvent).texts!;
    expect(texts).toHaveLength(4);
    expect(texts.map((t) => t.text)).toEqual(['a', 'b', 'c', 'd']);
    const codes = issues.map((i) => i.code);
    expect(codes).toContain('text-expressions');
    expect(codes).toContain('text-shortened');
  });

  it('MX6: a long rehearsal mark is cut to 24 characters and reported; the first mark of a measure wins; a mark in a later part is used when the lead part has none', () => {
    const long = 'R'.repeat(30);
    const body = `<measure number="1">${ATTR}<direction><direction-type><rehearsal>${long}</rehearsal></direction-type></direction><direction><direction-type><rehearsal>B</rehearsal></direction-type></direction>${note('C', 8, 'whole')}</measure>`;
    const { score, issues } = importMusicXml(wrap(body));
    expect(score.measures[0].rehearsal).toBe('R'.repeat(24));
    expect(issues.map((i) => i.code)).toContain('text-shortened');
    const two =
      `<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>A</part-name></score-part><score-part id="P2"><part-name>B</part-name></score-part></part-list>` +
      `<part id="P1"><measure number="1">${ATTR}${note('C', 8, 'whole')}</measure></part>` +
      `<part id="P2"><measure number="1">${ATTR}<direction><direction-type><rehearsal>C</rehearsal></direction-type></direction>${note('C', 8, 'whole')}</measure></part></score-partwise>`;
    expect(importMusicXml(two).score.measures[0].rehearsal).toBe('C');
  });

  it('MX7: down-bow and up-bow import as bowing; other technical marks are still reported', () => {
    const body = `<measure number="1">${ATTR}${note('C', 2, 'quarter', '<notations><technical><down-bow/></technical></notations>')}${note('D', 2, 'quarter', '<notations><technical><up-bow/><fingering>2</fingering></technical></notations>')}${note('E', 4, 'half')}</measure>`;
    const { score, issues } = importMusicXml(wrap(body));
    const ev = eventsOf(score, 0) as NoteEvent[];
    expect([ev[0].bowing, ev[1].bowing, ev[2].bowing]).toEqual(['down', 'up', undefined]);
    expect(issues.filter((i) => i.code === 'technical-unsupported')).toHaveLength(1);
  });
});
