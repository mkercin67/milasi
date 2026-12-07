// SPDX-License-Identifier: GPL-3.0-or-later
// M15-9a: single-sound percussion staves (a Tef) are imported as a drum part instead of being left out.
import { describe, expect, it } from 'vitest';
import type { NoteEvent, Score, ScoreEvent } from '../../src/core/model';
import { validateScore } from '../../src/core/validate';
import { deserializeScore, serializeScore } from '../../src/io/json';
import { exportMusicXml } from '../../src/io/musicxml/export';
import { importMusicXml } from '../../src/io/musicxml/import';

const unpitched = (instrument: string, dur: number, type: string): string =>
  `<note><unpitched><display-step>E</display-step><display-octave>4</display-octave></unpitched><duration>${dur}</duration><instrument id="${instrument}"/><voice>1</voice><type>${type}</type></note>`;
const pitched = (step: string, oct: number, dur: number, type: string): string =>
  `<note><pitch><step>${step}</step><octave>${oct}</octave></pitch><duration>${dur}</duration><voice>1</voice><type>${type}</type></note>`;

function file(instruments: string, tefNotes: string, midiInstruments: string): string {
  return `<?xml version="1.0"?><score-partwise version="3.1"><part-list>
<score-part id="P1"><part-name>Bendir</part-name><score-instrument id="P1-I1"><instrument-name>Timpani</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-channel>2</midi-channel><midi-program>48</midi-program></midi-instrument></score-part>
<score-part id="P2"><part-name>Tef</part-name>${instruments}${midiInstruments}</score-part>
</part-list>
<part id="P1"><measure number="1"><attributes><divisions>2</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>F</sign><line>4</line></clef></attributes>${pitched('G', 2, 8, 'whole')}</measure></part>
<part id="P2"><measure number="1"><attributes><divisions>2</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>percussion</sign></clef></attributes>${tefNotes}</measure></part>
</score-partwise>`;
}

const TEF_INSTRUMENT = '<score-instrument id="P2-I55"><instrument-name>Tambourine</instrument-name></score-instrument>';
const TEF_MIDI = '<midi-instrument id="P2-I55"><midi-channel>10</midi-channel><midi-program>1</midi-program><midi-unpitched>55</midi-unpitched></midi-instrument>';
const TEF_NOTES = unpitched('P2-I55', 4, 'half') + unpitched('P2-I55', 2, 'quarter') + unpitched('P2-I55', 2, 'quarter');

const eventsOf = (s: Score, part: number): ScoreEvent[] => s.measures.flatMap((m) => s.parts[part].staves[0].measures[m.id].voices[0].events);

describe('M15-9a percussion staves', () => {
  it('PI1: a staff of one percussion sound becomes a drum part: key 54 (the 1-based 55 of the file), the rhythm kept, notes at the display position', () => {
    const r = importMusicXml(file('', TEF_NOTES, TEF_INSTRUMENT + TEF_MIDI));
    const tef = r.score.parts[1];
    expect(tef.drumKey).toBe(54);
    expect(tef.midiChannel).toBe(9);
    const ev = eventsOf(r.score, 1);
    expect(ev.map((e) => [e.kind, e.baseType])).toEqual([['note', 'half'], ['note', 'quarter'], ['note', 'quarter']]);
    expect(ev.every((e) => e.kind === 'note' && e.pitches[0].step === 'E' && e.pitches[0].octave === 4)).toBe(true);
    expect(r.issues.map((i) => i.code)).not.toContain('unpitched-notes');
    // the percussion clef is supported since M24
    expect(r.issues.map((i) => i.code)).not.toContain('clef-unsupported');
  });

  it('PI2: the pitched part next to it is untouched and has no drum key', () => {
    const r = importMusicXml(file('', TEF_NOTES, TEF_INSTRUMENT + TEF_MIDI));
    expect(r.score.parts[0].drumKey).toBeUndefined();
    expect((eventsOf(r.score, 0)[0] as NoteEvent).pitches[0]).toMatchObject({ step: 'G', octave: 2 });
  });

  it('PI3: several percussion sounds in one staff are left out and reported, as before; the gap is filled with a rest', () => {
    const second = '<midi-instrument id="P2-I36"><midi-channel>10</midi-channel><midi-program>1</midi-program><midi-unpitched>36</midi-unpitched></midi-instrument>';
    const notes = unpitched('P2-I55', 4, 'half') + unpitched('P2-I36', 4, 'half');
    const r = importMusicXml(file('', notes, TEF_INSTRUMENT + TEF_MIDI + second));
    expect(r.score.parts[1].drumKey).toBeUndefined();
    expect(eventsOf(r.score, 1).every((e) => e.kind === 'rest')).toBe(true);
    expect(r.issues.map((i) => i.code)).toContain('unpitched-notes');
  });

  it('PI4: unpitched notes of an instrument with no known percussion key are left out and reported', () => {
    const r = importMusicXml(file('', unpitched('P2-I9', 8, 'whole'), '<midi-instrument id="P2-I9"><midi-channel>10</midi-channel></midi-instrument>'));
    expect(r.score.parts[1].drumKey).toBeUndefined();
    expect(r.issues.map((i) => i.code)).toContain('unpitched-notes');
  });

  it('PI5: validation accepts a key from 0 to 127 and flags anything else', () => {
    const r = importMusicXml(file('', TEF_NOTES, TEF_INSTRUMENT + TEF_MIDI));
    expect(validateScore(r.score).map((p) => p.code)).not.toContain('invalid-drum-key');
    const bad = structuredClone(r.score);
    bad.parts[1].drumKey = 200;
    expect(validateScore(bad).map((p) => p.code)).toContain('invalid-drum-key');
    bad.parts[1].drumKey = 1.5;
    expect(validateScore(bad).map((p) => p.code)).toContain('invalid-drum-key');
  });

  it('PI6: the JSON file keeps the drum key', () => {
    const r = importMusicXml(file('', TEF_NOTES, TEF_INSTRUMENT + TEF_MIDI));
    expect(deserializeScore(serializeScore(r.score)).parts[1].drumKey).toBe(54);
  });
});

describe('M15-9c percussion staves in MusicXML export', () => {
  it('PE1: a drum part is written as unpitched notes with its key and comes back as the same drum part', () => {
    const first = importMusicXml(file('', TEF_NOTES, TEF_INSTRUMENT + TEF_MIDI)).score;
    const xml = exportMusicXml(first).replace(/>\s+</g, '><');
    const tefXml = xml.slice(xml.indexOf('<part id="P2">'));
    expect(tefXml).toContain('<unpitched><display-step>E</display-step><display-octave>4</display-octave></unpitched>');
    expect(tefXml).not.toContain('<pitch>');
    expect(xml).toContain('<midi-unpitched>55</midi-unpitched>');
    const back = importMusicXml(xml);
    expect(back.score.parts[1].drumKey).toBe(54);
    expect(eventsOf(back.score, 1).map((e) => [e.kind, e.baseType])).toEqual([['note', 'half'], ['note', 'quarter'], ['note', 'quarter']]);
    expect(back.issues.map((i) => i.code)).not.toContain('unpitched-notes');
  });

  it('PE2: a normal part is still written with pitches and has no percussion key', () => {
    const xml = exportMusicXml(importMusicXml(file('', TEF_NOTES, TEF_INSTRUMENT + TEF_MIDI)).score).replace(/>\s+</g, '><');
    const bendirXml = xml.slice(xml.indexOf('<part id="P1">'), xml.indexOf('<part id="P2">'));
    expect(bendirXml).toContain('<pitch>');
    expect(bendirXml).not.toContain('<unpitched>');
    expect(xml.split('<midi-unpitched>')).toHaveLength(2);
  });
});
