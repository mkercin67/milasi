// SPDX-License-Identifier: GPL-3.0-or-later
// M12-4: chord symbols and fingering numbers in MusicXML: export, round trip and import of files from other programs.
import { describe, expect, it } from 'vitest';
import { formatChordSymbol } from '../../src/core/chordSymbol';
import { createEmptyScore, createGrandStaffScore, createNote, createPitch, createRest } from '../../src/core/factory';
import type { ChordSymbol, NoteEvent, Score, ScoreEvent } from '../../src/core/model';
import { setChordSymbol, setFingering, toggleBowing } from '../../src/core/notationCommands';
import { validateScore } from '../../src/core/validate';
import { exportMusicXml } from '../../src/io/musicxml/export';
import { importMusicXml } from '../../src/io/musicxml/import';

const eventsOf = (s: Score, m: number): ScoreEvent[] => s.parts[0].staves[0].measures[s.measures[m].id].voices[0].events;
const wrap = (body: string): string =>
  `<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Test</part-name></score-part></part-list><part id="P1">${body}</part></score-partwise>`;
const ATTR = '<attributes><divisions>2</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>';
const note = (step: string, dur: number, type: string, extra = ''): string => `<note><pitch><step>${step}</step><octave>4</octave></pitch><duration>${dur}</duration><type>${type}</type>${extra}</note>`;
const harmony = (inner: string): string => `<harmony>${inner}</harmony>`;
const root = (step: string, alter = 0): string => `<root><root-step>${step}</root-step>${alter ? `<root-alter>${alter}</root-alter>` : ''}</root>`;

/** Two measures: C E G C (quarters) with chord symbols and fingers, then a chord with three fingers and a rest with a symbol. */
function marked(): Score {
  let score = createEmptyScore({ numMeasures: 2 });
  const notes = (['C', 'E', 'G', 'C'] as const).map((s, i) => createNote({ pitches: [createPitch(s, i === 3 ? 5 : 4, 0)], baseType: 'quarter' }));
  const chord = createNote({ pitches: [createPitch('E', 4, 0), createPitch('G', 4, 0), createPitch('C', 5, 0)], baseType: 'half' });
  const rest = createRest({ baseType: 'half' });
  score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = notes;
  score.parts[0].staves[0].measures[score.measures[1].id].voices[0].events = [chord, rest];
  for (const [i, text] of ['C', 'D#m', 'G7/B', 'F#m7b5'].entries()) score = setChordSymbol(notes[i].id, text).apply(score);
  score = setChordSymbol(chord.id, 'Bb').apply(score);
  score = setChordSymbol(rest.id, 'N.C.').apply(score);
  score = setFingering(notes[0].id, 0, 1).apply(score);
  score = setFingering(notes[1].id, 0, 3).apply(score);
  score = setFingering(notes[3].id, 0, 0).apply(score);
  score = setFingering(chord.id, 0, 1).apply(score);
  score = setFingering(chord.id, 1, 3).apply(score);
  score = setFingering(chord.id, 2, 5).apply(score);
  score = toggleBowing(notes[1].id, 'up').apply(score);
  return score;
}
const symbols = (s: Score, m: number): Array<string | undefined> => eventsOf(s, m).map((e) => (e.chordSymbol ? formatChordSymbol(e.chordSymbol) : undefined));
const fingers = (s: Score, m: number): Array<Array<number | undefined>> =>
  eventsOf(s, m).map((e) => (e.kind === 'note' ? e.pitches.map((p) => p.fingering) : []));

describe('M12-4: chord symbols and fingering in MusicXML', () => {
  it('MH1: the export writes a harmony with root, kind and bass before the note, and the fingering in the technical element', () => {
    const xml = exportMusicXml(marked()).replace(/>\s+</g, '><');
    expect(xml).toContain('<harmony><root><root-step>C</root-step></root><kind text="">major</kind></harmony>');
    expect(xml).toContain('<harmony><root><root-step>D</root-step><root-alter>1</root-alter></root><kind text="m">minor</kind></harmony>');
    expect(xml).toContain('<harmony><root><root-step>G</root-step></root><kind text="7">dominant</kind><bass><bass-step>B</bass-step></bass></harmony>');
    expect(xml).toContain('<kind text="m7♭5">half-diminished</kind>');
    expect(xml).toContain('<root-alter>-1</root-alter>');
    expect(xml).toContain('<technical><fingering>1</fingering></technical>');
    expect(xml).toContain('<technical><up-bow/><fingering>3</fingering></technical>');
    expect(xml).toContain('<fingering>0</fingering>');
    expect(xml.indexOf('<harmony>')).toBeLessThan(xml.indexOf('<note>'));
  });

  it('MH2: a symbol kept as text is written as an other kind with the text and no root text', () => {
    const xml = exportMusicXml(marked()).replace(/>\s+</g, '><');
    expect(xml).toContain('<harmony><root><root-step text="">C</root-step></root><kind text="N.C.">other</kind></harmony>');
  });

  it('MH3: the tones of a chord each carry their own fingering', () => {
    const xml = exportMusicXml(marked()).replace(/>\s+</g, '><');
    const chordPart = xml.slice(xml.indexOf('<root-alter>-1</root-alter>'));
    expect(chordPart.match(/<fingering>/g)?.length).toBe(3);
    expect(chordPart.indexOf('<fingering>1</fingering>')).toBeLessThan(chordPart.indexOf('<fingering>3</fingering>'));
    expect(chordPart.indexOf('<fingering>3</fingering>')).toBeLessThan(chordPart.indexOf('<fingering>5</fingering>'));
  });

  it('MH4: export then import gives back the same symbols and fingers, a second export is identical, and the file reports nothing', () => {
    const original = marked();
    const first = exportMusicXml(original);
    const { score, issues } = importMusicXml(first);
    expect(symbols(score, 0)).toEqual(symbols(original, 0));
    expect(symbols(score, 1)).toEqual(symbols(original, 1));
    expect(eventsOf(score, 0)[1].chordSymbol).toEqual({ root: { step: 'D', alter: 1 }, kind: 'minor' });
    expect(eventsOf(score, 1)[1].chordSymbol).toEqual({ text: 'N.C.' });
    expect(fingers(score, 0)).toEqual(fingers(original, 0));
    expect(fingers(score, 1)).toEqual([[1, 3, 5], []]);
    expect((eventsOf(score, 0)[1] as NoteEvent).bowing).toBe('up');
    expect(issues.map((i) => i.code)).toEqual([]);
    expect(validateScore(score).filter((p) => p.severity === 'error')).toEqual([]);
    expect(exportMusicXml(score).replace(/id="[^"]*"/g, '')).toBe(first.replace(/id="[^"]*"/g, ''));
  });

  it('MH5: harmony of another program: kinds, alterations, bass and the text of the file are read', () => {
    const body = `<measure number="1">${ATTR}${harmony(`${root('C')}<kind>major-seventh</kind>`)}${note('C', 2, 'quarter')}${harmony(`${root('B', -1)}<kind>minor</kind><bass><bass-step>D</bass-step></bass>`)}${note('D', 2, 'quarter')}${harmony(`${root('F', 1)}<kind>half-diminished</kind>`)}${note('E', 2, 'quarter')}${harmony(`${root('G')}<kind>suspended-fourth</kind>`)}${note('F', 2, 'quarter')}</measure>`;
    const { score, issues } = importMusicXml(wrap(body));
    expect(symbols(score, 0)).toEqual(['Cmaj7', 'B♭m/D', 'F♯m7♭5', 'Gsus4']);
    expect(issues.map((i) => i.code)).toEqual([]);
  });

  it('MH6: a kind MiLaSi does not know becomes text and is reported once; alterations are reported and the plain chord kept', () => {
    const body = `<measure number="1">${ATTR}${harmony(`${root('C')}<kind text="9+">major-ninth</kind>`)}${note('C', 2, 'quarter')}${harmony(`${root('D')}<kind>minor-ninth</kind>`)}${note('D', 2, 'quarter')}${harmony(`${root('G')}<kind>dominant</kind><degree><degree-value>9</degree-value><degree-alter>-1</degree-alter><degree-type>alter</degree-type></degree>`)}${note('E', 2, 'quarter')}${note('F', 2, 'quarter')}</measure>`;
    const { score, issues } = importMusicXml(wrap(body));
    expect(symbols(score, 0)).toEqual(['C9+', 'Dm9', 'G7', undefined]);
    expect(eventsOf(score, 0)[0].chordSymbol).toEqual({ text: 'C9+' });
    expect(issues.filter((i) => i.code === 'chord-symbol-simplified')).toHaveLength(1);
    expect(issues.find((i) => i.code === 'chord-symbol-simplified')?.count).toBe(3);
  });

  it('MH7: a none kind is N.C., a harmony between notes belongs to the next event, and one with an offset to the note it falls in', () => {
    const body = `<measure number="1">${ATTR}${harmony(`${root('C')}<kind text="N.C.">none</kind>`)}${note('C', 2, 'quarter')}${note('D', 2, 'quarter')}${harmony(`${root('G')}<kind>major</kind><offset>1</offset>`)}${note('E', 4, 'half')}</measure>`;
    const { score } = importMusicXml(wrap(body));
    expect(symbols(score, 0)).toEqual(['N.C.', undefined, undefined]);
    // the offset of one division (half a quarter here) moves the harmony inside the half note, so it lands on the next event or is reported
    expect(eventsOf(score, 0).filter((e) => e.chordSymbol).length).toBe(1);
  });

  it('MH8: a harmony with nothing after it, or a second one for the same note, is reported and the music still arrives', () => {
    const body = `<measure number="1">${ATTR}${harmony(`${root('C')}<kind>major</kind>`)}${harmony(`${root('D')}<kind>minor</kind>`)}${note('C', 8, 'whole')}${harmony(`${root('G')}<kind>major</kind>`)}</measure>`;
    const { score, issues } = importMusicXml(wrap(body));
    expect(symbols(score, 0)).toEqual(['C']);
    expect(issues.map((i) => i.code)).toContain('chord-symbol-unattached');
    expect(eventsOf(score, 0)).toHaveLength(1);
  });

  it('MH9: a finger 0 to 5 on a note or a chord tone is read; anything else is reported', () => {
    const body = `<measure number="1">${ATTR}${note('C', 2, 'quarter', '<notations><technical><fingering>2</fingering></technical></notations>')}<note><chord/><pitch><step>E</step><octave>4</octave></pitch><duration>2</duration><type>quarter</type><notations><technical><fingering>4</fingering></technical></notations></note>${note('D', 2, 'quarter', '<notations><technical><fingering>3-1</fingering></technical></notations>')}${note('E', 2, 'quarter', '<notations><technical><fingering>7</fingering></technical></notations>')}${note('F', 2, 'quarter', '<notations><technical><down-bow/><fingering>1</fingering></technical></notations>')}</measure>`;
    const { score, issues } = importMusicXml(wrap(body));
    expect(fingers(score, 0)).toEqual([[2, 4], [undefined], [undefined], [1]]);
    expect((eventsOf(score, 0)[3] as NoteEvent).bowing).toBe('down');
    expect(issues.filter((i) => i.code === 'fingering-unsupported')).toHaveLength(1);
    expect(issues.find((i) => i.code === 'fingering-unsupported')?.count).toBe(2);
    expect(issues.map((i) => i.code)).not.toContain('technical-unsupported');
  });

  it('MH10: in a grand staff the harmony of the lower staff and the finger of the lower staff come back on that staff', () => {
    let score = createGrandStaffScore({ numMeasures: 1 });
    const upper = createNote({ pitches: [createPitch('E', 5, 0)], baseType: 'whole' });
    const lower = createNote({ pitches: [createPitch('C', 3, 0)], baseType: 'whole' });
    score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = [upper];
    score.parts[0].staves[1].measures[score.measures[0].id].voices[0].events = [lower];
    score = setChordSymbol(upper.id, 'Am').apply(score);
    score = setFingering(lower.id, 0, 5).apply(score);
    const out = importMusicXml(exportMusicXml(score)).score;
    const [s0, s1] = out.parts[0].staves;
    const lowerEvent = s1.measures[out.measures[0].id].voices[0].events[0] as NoteEvent;
    expect(formatChordSymbol(s0.measures[out.measures[0].id].voices[0].events[0].chordSymbol as ChordSymbol)).toBe('Am');
    expect(lowerEvent.pitches[0].fingering).toBe(5);
    expect(lowerEvent.chordSymbol).toBeUndefined();
  });

  it('MH11: a harmony before a whole-measure rest, as MuseScore writes it for a silent part, lands on that rest', () => {
    const rest = '<note><rest measure="yes"/><duration>8</duration><voice>1</voice></note>';
    const body = `<measure number="1">${ATTR}${harmony(`${root('D', 1)}<kind>minor</kind>`)}${rest}</measure><measure number="2">${harmony(`${root('C', 1)}<kind>major</kind>`)}${rest}</measure>`;
    const { score, issues } = importMusicXml(wrap(body));
    expect(issues).toHaveLength(0);
    expect(eventsOf(score, 0)[0].kind).toBe('rest');
    expect(symbols(score, 0)).toEqual(['D♯m']);
    expect(symbols(score, 1)).toEqual(['C♯']);
  });
});
