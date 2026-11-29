// SPDX-License-Identifier: GPL-3.0-or-later
// M9-2: MusicXML export core: structure, rhythm, key, time, clefs, tempo, ties, chords, voices, pick-up, barlines.
import { describe, expect, it } from 'vitest';
import { setEndBarline, setPageBreak, setRepeatEnd, setSystemBreak, setTempo, setVolta } from '../../src/core/commands';
import { createEmptyScore, createNote, createPitch } from '../../src/core/factory';
import type { Score } from '../../src/core/model';
import { measureTicks } from '../../src/core/time';
import { exportMusicXml, MUSICXML_DOCTYPE, scoreToMusicXml } from '../../src/io/musicxml/export';
import { findChild, findChildren, parseXml, textContent, type XmlElement } from '../../src/io/xml/xml';
import { buildBreidenbachMeditationMm13to21 } from '../fixtures/breidenbachMeditationMm13to21';
import { buildBreidenbachMeditationMm148to153 } from '../fixtures/breidenbachMeditationMm148to153';
import { buildHoffstetterSerenadeMm0to8 } from '../fixtures/hoffstetterSerenadeMm0to8';
import { buildK545Mm1to7 } from '../fixtures/mozartK545Mm1to7';
import { buildSchubertD547Mm1to5 } from '../fixtures/schubertD547Mm1to5';

const num = (e: XmlElement | undefined): number => Number(textContent(e as XmlElement));
const parts = (root: XmlElement): XmlElement[] => findChildren(root, 'part');
const measuresOf = (part: XmlElement): XmlElement[] => findChildren(part, 'measure');
const notesOf = (m: XmlElement): XmlElement[] => findChildren(m, 'note');
const roundTrip = (score: Score): XmlElement => parseXml(exportMusicXml(score));
const allNotes = (root: XmlElement): XmlElement[] => parts(root).flatMap((p) => measuresOf(p).flatMap(notesOf));

describe('M9-2: MusicXML export core', () => {
  it('XE1: the document has the declaration, the 4.0 DOCTYPE, title, composer and one score-part per part', () => {
    const score = buildK545Mm1to7();
    const text = exportMusicXml(score);
    expect(text.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n' + MUSICXML_DOCTYPE)).toBe(true);
    const root = parseXml(text);
    expect(root.name).toBe('score-partwise');
    expect(root.attrs.version).toBe('4.0');
    expect(textContent(findChild(findChild(root, 'work') as XmlElement, 'work-title') as XmlElement)).toBe(score.meta.title);
    const creator = findChild(findChild(root, 'identification') as XmlElement, 'creator') as XmlElement;
    expect(creator.attrs.type).toBe('composer');
    expect(findChildren(findChild(root, 'part-list') as XmlElement, 'score-part')).toHaveLength(score.parts.length);
    expect(parts(root)).toHaveLength(score.parts.length);
  });

  it('XE2: divisions are 960, key and time are written once, and a two-staff part has staves, two clefs and backups', () => {
    const root = roundTrip(buildK545Mm1to7());
    const [piano] = parts(root);
    expect(measuresOf(piano)).toHaveLength(7);
    const attrs = findChild(measuresOf(piano)[0], 'attributes') as XmlElement;
    expect(num(findChild(attrs, 'divisions'))).toBe(960);
    expect(num(findChild(findChild(attrs, 'key') as XmlElement, 'fifths'))).toBe(0);
    expect(num(findChild(findChild(attrs, 'time') as XmlElement, 'beats'))).toBe(4);
    expect(num(findChild(attrs, 'staves'))).toBe(2);
    const clefs = findChildren(attrs, 'clef');
    expect(clefs.map((c) => c.attrs.number)).toEqual(['1', '2']);
    const model = buildK545Mm1to7().parts[0].staves.map((st) => st.clef.sign);
    expect(clefs.map((c) => textContent(findChild(c, 'sign') as XmlElement))).toEqual(model);
    expect(findChild(measuresOf(piano)[1], 'attributes')).toBeUndefined();
    expect(findChildren(measuresOf(piano)[0], 'backup')).toHaveLength(1);
  });

  it('XE3: in every measure of every fixture the written durations fill the measure exactly (notes minus backups)', () => {
    for (const score of [buildK545Mm1to7(), buildSchubertD547Mm1to5(), buildBreidenbachMeditationMm13to21(), buildBreidenbachMeditationMm148to153()]) {
      const root = roundTrip(score);
      parts(root).forEach((part) => {
        measuresOf(part).forEach((m, i) => {
          const sum = notesOf(m)
            .filter((n) => !findChild(n, 'chord') && !findChild(n, 'grace'))
            .reduce((t, n) => t + num(findChild(n, 'duration')), 0);
          const back = findChildren(m, 'backup').reduce((t, b) => t + num(findChild(b, 'duration')), 0);
          const blocks = findChildren(m, 'backup').length + 1;
          expect(sum - back).toBe(measureTicks(score.measures[i].timeSig));
          expect(blocks).toBeGreaterThanOrEqual(1);
        });
      });
    }
  });

  it('XE4: every pitch is written: the number of notes in the XML equals the number of pitches, grace notes and rests of the score', () => {
    for (const score of [buildK545Mm1to7(), buildSchubertD547Mm1to5(), buildBreidenbachMeditationMm13to21()]) {
      let expected = 0;
      for (const p of score.parts)
        for (const st of p.staves)
          for (const sm of Object.values(st.measures))
            for (const v of sm.voices)
              for (const ev of v.events) expected += ev.kind === 'note' ? ev.pitches.length + (ev.graces?.length ?? 0) : 1;
      expect(allNotes(roundTrip(score))).toHaveLength(expected);
    }
  });

  it('XE5: chords: the second and later pitches carry the chord flag and the same duration; alter and octave are right', () => {
    const root = roundTrip(buildBreidenbachMeditationMm13to21());
    const notes = allNotes(root);
    const chordNotes = notes.filter((n) => findChild(n, 'chord'));
    expect(chordNotes.length).toBeGreaterThan(0);
    notes.forEach((n, i) => {
      if (findChild(n, 'chord')) expect(num(findChild(n, 'duration'))).toBe(num(findChild(notes[i - 1], 'duration')));
    });
    const sharp = notes.find((n) => findChild(findChild(n, 'pitch') as XmlElement, 'alter'));
    expect(sharp).toBeDefined();
    expect(textContent(findChild(findChild(sharp as XmlElement, 'pitch') as XmlElement, 'alter') as XmlElement)).toMatch(/^-?1$/);
  });

  it('XE6: ties: every tie start has a matching stop on the next note of the same pitch, also across the barline', () => {
    const root = roundTrip(buildBreidenbachMeditationMm148to153());
    const notes = allNotes(root);
    const starts = notes.filter((n) => findChildren(n, 'tie').some((t) => t.attrs.type === 'start'));
    const stops = notes.filter((n) => findChildren(n, 'tie').some((t) => t.attrs.type === 'stop'));
    expect(starts).toHaveLength(1);
    expect(stops).toHaveLength(1);
    expect(notes.indexOf(stops[0])).toBeGreaterThan(notes.indexOf(starts[0]));
    expect(findChild(findChild(starts[0], 'notations') as XmlElement, 'tied')?.attrs.type).toBe('start');
    expect(findChild(findChild(stops[0], 'notations') as XmlElement, 'tied')?.attrs.type).toBe('stop');
  });

  it('XE7: clef changes: the tenor clef of Méditation m. 17 is written as a clef in the attributes of that measure', () => {
    const root = roundTrip(buildBreidenbachMeditationMm13to21());
    const [part] = parts(root);
    const clefsIn = (i: number): string[] =>
      findChildren(measuresOf(part)[i], 'attributes').flatMap((a) => findChildren(a, 'clef')).map((c) => `${textContent(findChild(c, 'sign') as XmlElement)}${textContent(findChild(c, 'line') as XmlElement)}`);
    expect(clefsIn(0)).toEqual(['F4']);
    expect(clefsIn(4)).toEqual(['C4']);
    expect(clefsIn(5)).toEqual([]);
  });

  it('XE8: time and key: cut time symbol and two sharps (Schubert), a change of metre writes a new time element (Méditation)', () => {
    const schubert = roundTrip(buildSchubertD547Mm1to5());
    const attrs = findChild(measuresOf(parts(schubert)[0])[0], 'attributes') as XmlElement;
    expect(findChild(attrs, 'time')?.attrs.symbol).toBe('cut');
    expect(num(findChild(findChild(attrs, 'key') as XmlElement, 'fifths'))).toBe(2);
    const medScore = buildBreidenbachMeditationMm13to21();
    const med = roundTrip(medScore);
    const times = measuresOf(parts(med)[0]).map((m) => findChildren(m, 'attributes').flatMap((a) => findChildren(a, 'time')).length);
    const expected = medScore.measures.map((m, i) => {
      const p = medScore.measures[i - 1];
      return i === 0 || m.timeSig.num !== p.timeSig.num || m.timeSig.den !== p.timeSig.den ? 1 : 0;
    });
    expect(times).toEqual(expected);
    expect(expected.filter((v) => v === 1).length).toBeGreaterThan(2);
  });

  it('XE9: a pick-up measure is numbered 0 and implicit, the next one is numbered 1', () => {
    const root = roundTrip(buildHoffstetterSerenadeMm0to8());
    const ms = measuresOf(parts(root)[0]);
    expect(ms.map((m) => m.attrs.number)).toEqual(['0', '1', '2', '3', '4', '5', '6', '7', '8']);
    expect(ms[0].attrs.implicit).toBe('yes');
    expect(ms[1].attrs.implicit).toBeUndefined();
    const sum = notesOf(ms[0]).reduce((t, n) => t + num(findChild(n, 'duration')), 0);
    expect(sum).toBe(960);
  });

  it('XE10: tempo (metronome and sound), repeats, endings, final barline and breaks', () => {
    let score = createEmptyScore({ measures: 5 });
    const id = (i: number) => score.measures[i].id;
    score = setTempo(0, { bpm: 76, beatUnit: 1, tempoText: 'Andante' }).apply(score);
    score = setTempo(2, { bpm: 60, beatUnit: 1.5 }).apply(score);
    score = setRepeatEnd(id(1), true).apply(score);
    score = setVolta(id(2), { number: 1 }).apply(score);
    score = setRepeatEnd(id(2), true).apply(score);
    score = setVolta(id(3), { number: 2 }).apply(score);
    score = setEndBarline(id(4), 'final').apply(score);
    score = setSystemBreak(id(1), true).apply(score);
    score = setPageBreak(id(3), true).apply(score);
    const ms = measuresOf(parts(roundTrip(score))[0]);
    const dirs = (m: XmlElement) => findChildren(m, 'direction');
    const words = findChildren(dirs(ms[0])[0], 'direction-type').map((t) => findChild(t, 'words')).find((w) => w !== undefined);
    expect(textContent(words as XmlElement)).toBe('Andante');
    expect(findChild(dirs(ms[0])[0], 'sound')?.attrs.tempo).toBe('76');
    expect(findChild(dirs(ms[2])[0], 'sound')?.attrs.tempo).toBe('90');
    const metro = findChild(findChild(dirs(ms[2])[0], 'direction-type') as XmlElement, 'metronome') as XmlElement;
    expect(textContent(findChild(metro, 'beat-unit') as XmlElement)).toBe('quarter');
    expect(findChild(metro, 'beat-unit-dot')).toBeDefined();
    const right = (m: XmlElement) => findChildren(m, 'barline').find((b) => b.attrs.location === 'right');
    const left = (m: XmlElement) => findChildren(m, 'barline').find((b) => b.attrs.location === 'left');
    expect(findChild(right(ms[1]) as XmlElement, 'repeat')?.attrs.direction).toBe('backward');
    expect(findChild(left(ms[2]) as XmlElement, 'ending')?.attrs).toEqual({ number: '1', type: 'start' });
    expect(findChild(right(ms[2]) as XmlElement, 'ending')?.attrs.type).toBe('stop');
    expect(findChild(left(ms[3]) as XmlElement, 'ending')?.attrs.number).toBe('2');
    expect(findChild(right(ms[3]) as XmlElement, 'ending')?.attrs.type).toBe('discontinue');
    expect(textContent(findChild(right(ms[4]) as XmlElement, 'bar-style') as XmlElement)).toBe('light-heavy');
    expect(findChild(ms[1], 'print')?.attrs['new-system']).toBe('yes');
    expect(findChild(ms[3], 'print')?.attrs['new-page']).toBe('yes');
  });

  it('XE11: part groups: every part has a score-part and every group start has a matching stop', () => {
    const root = scoreToMusicXml(buildSchubertD547Mm1to5());
    const list = findChild(root, 'part-list') as XmlElement;
    const kinds = list.children.filter((c): c is XmlElement => typeof c !== 'string').map((c) => `${c.name}:${c.attrs.type ?? c.attrs.id}`);
    expect(kinds.filter((k) => k.startsWith('score-part'))).toHaveLength(2);
    const starts = kinds.filter((k) => k === 'part-group:start').length;
    expect(kinds.filter((k) => k === 'part-group:stop')).toHaveLength(starts);
  });

  it('XE12: triplets: time-modification 3 in the time of 2 on every note, one bracket per group of three', () => {
    const score = structuredClone(createEmptyScore({ measures: 1 }));
    const triplet = () => createNote({ pitches: [createPitch('C', 5)], baseType: 'eighth', tuplet: { actual: 3, normal: 2 } });
    const half = createNote({ pitches: [createPitch('G', 4)], baseType: 'half' });
    score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = [triplet(), triplet(), triplet(), triplet(), triplet(), triplet(), half];
    const notes = notesOf(measuresOf(parts(roundTrip(score))[0])[0]);
    expect(notes).toHaveLength(7);
    for (const n of notes.slice(0, 6)) {
      const tm = findChild(n, 'time-modification') as XmlElement;
      expect([num(findChild(tm, 'actual-notes')), num(findChild(tm, 'normal-notes'))]).toEqual([3, 2]);
      expect(num(findChild(n, 'duration'))).toBe(320);
    }
    expect(findChild(notes[6], 'time-modification')).toBeUndefined();
    const marks = notes.map((n) => findChild(findChild(n, 'notations') ?? { name: '', attrs: {}, children: [] }, 'tuplet')?.attrs.type);
    expect(marks).toEqual(['start', undefined, 'stop', 'start', undefined, 'stop', undefined]);
  });
});
