// SPDX-License-Identifier: GPL-3.0-or-later
// M14-5: piano pedal and figured bass in MusicXML: export, round trip and import of files from other programs.
import { describe, expect, it } from 'vitest';
import { createEmptyScore, createGrandStaffScore, createNote, createPitch, createRest } from '../../src/core/factory';
import { formatFiguredBass } from '../../src/core/figuredBass';
import type { Score, ScoreEvent } from '../../src/core/model';
import { addPedal, setFiguredBass } from '../../src/core/notationCommands';
import { validateScore } from '../../src/core/validate';
import { exportMusicXml } from '../../src/io/musicxml/export';
import { importMusicXml } from '../../src/io/musicxml/import';

const eventsOf = (s: Score, staffIdx = 0): ScoreEvent[] => s.measures.flatMap((m) => s.parts[0].staves[staffIdx].measures[m.id].voices[0].events);
const flat = (xml: string): string => xml.replace(/>\s+</g, '><');
const wrap = (body: string): string =>
  `<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Test</part-name></score-part></part-list><part id="P1">${body}</part></score-partwise>`;
/** Position of the n-th occurrence (1-based) of a text. */
const nth = (text: string, what: string, n: number): number => {
  let at = -1;
  for (let i = 0; i < n; i++) at = text.indexOf(what, at + 1);
  return at;
};
const ATTR = '<attributes><divisions>2</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>';
const ATTR2 = '<attributes><divisions>2</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>';
const note = (step: string, dur: number, extra = '', staff = 0): string =>
  `<note><pitch><step>${step}</step><octave>4</octave></pitch><duration>${dur}</duration><type>quarter</type>${staff ? `<staff>${staff}</staff>` : ''}${extra}</note>`;
const pedalDir = (attrs: string, staff = 0): string => `<direction placement="below"><direction-type><pedal ${attrs}/></direction-type>${staff ? `<staff>${staff}</staff>` : ''}</direction>`;
const fourNotes = (): string => ['C', 'D', 'E', 'F'].map((s) => note(s, 2)).join('');

/** Eight quarter notes over two measures. */
function eight(): Score {
  const score = createEmptyScore({ numMeasures: 2 });
  for (const m of score.measures) {
    score.parts[0].staves[0].measures[m.id].voices[0].events = (['C', 'D', 'E', 'F'] as const).map((s) => createNote({ pitches: [createPitch(s, 4, 0)], baseType: 'quarter' }));
  }
  return score;
}
/** Pedals as [start index, end index, style] of the events of a staff, in the order they start. */
const pedalSpans = (s: Score, staffIdx = 0): Array<[number, number, string]> => {
  const ids = eventsOf(s, staffIdx).map((e) => e.id);
  return (s.parts[0].staves[staffIdx].pedals ?? []).map((p): [number, number, string] => [ids.indexOf(p.startEventId), ids.indexOf(p.endEventId), p.style ?? 'text']).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
};
const figures = (s: Score, staffIdx = 0): Array<string | undefined> => eventsOf(s, staffIdx).map((e) => (e.figuredBass ? formatFiguredBass(e.figuredBass) : undefined));

describe('M14-5: pedal and figured bass in MusicXML', () => {
  it('MX1: a pedal is written as a start before its first note and a stop after its last, with the style in the line attribute', () => {
    let score = eight();
    const ev = eventsOf(score);
    score = addPedal(score.parts[0].staves[0].id, ev[0].id, ev[2].id, 'text').apply(score);
    score = addPedal(score.parts[0].staves[0].id, ev[4].id, ev[6].id, 'line').apply(score);
    const xml = flat(exportMusicXml(score));
    expect(xml).toContain('<pedal type="start" number="1" line="no" sign="yes"/>');
    expect(xml).toContain('<pedal type="start" number="1" line="yes" sign="yes"/>');
    expect(xml.match(/<pedal type="stop" number="1"\/>/g)).toHaveLength(2);
    expect(xml.indexOf('<pedal type="start"')).toBeLessThan(nth(xml, '<note>', 1));
    // the first pedal covers the first three notes: its stop comes after the third note and before the fourth
    expect(xml.indexOf('<pedal type="stop"')).toBeGreaterThan(nth(xml, '<note>', 3));
    expect(xml.indexOf('<pedal type="stop"')).toBeLessThan(nth(xml, '<note>', 4));
  });

  it('MX2: a pedal that ends where another starts is written as a change, and the file has one start, one change and one stop', () => {
    let score = eight();
    const ev = eventsOf(score);
    const staffId = score.parts[0].staves[0].id;
    score = addPedal(staffId, ev[0].id, ev[3].id).apply(score);
    score = addPedal(staffId, ev[3].id, ev[6].id).apply(score);
    const xml = flat(exportMusicXml(score));
    expect(xml.match(/<pedal type="start"/g)).toHaveLength(1);
    expect(xml.match(/<pedal type="change" number="1"/g)).toHaveLength(1);
    expect(xml.match(/<pedal type="stop"/g)).toHaveLength(1);
    expect(pedalSpans(importMusicXml(exportMusicXml(score)).score)).toEqual([[0, 3, 'text'], [3, 6, 'text']]);
  });

  it('MX3: figured bass is written before its note: prefix, number and suffix of each figure, then the duration', () => {
    let score = eight();
    const ev = eventsOf(score);
    score = setFiguredBass(ev[0].id, '6 4').apply(score);
    score = setFiguredBass(ev[1].id, '#6\\ 4+').apply(score);
    score = setFiguredBass(ev[2].id, 'b').apply(score);
    const xml = flat(exportMusicXml(score));
    expect(xml).toContain('<figured-bass><figure><figure-number>6</figure-number></figure><figure><figure-number>4</figure-number></figure><duration>960</duration></figured-bass>');
    expect(xml).toContain('<figure><prefix>sharp</prefix><figure-number>6</figure-number><suffix>backslash</suffix></figure><figure><figure-number>4</figure-number><suffix>plus</suffix></figure>');
    expect(xml).toContain('<figure><prefix>flat</prefix></figure>');
    expect(xml.indexOf('<figured-bass>')).toBeLessThan(xml.indexOf('<note>'));
  });

  it('MX4: export then import gives back the same pedals and figures, the file reports nothing, and a second export is identical', () => {
    let score = eight();
    const ev = eventsOf(score);
    const staffId = score.parts[0].staves[0].id;
    score = addPedal(staffId, ev[0].id, ev[2].id, 'line').apply(score);
    score = addPedal(staffId, ev[2].id, ev[3].id, 'text').apply(score);
    score = addPedal(staffId, ev[5].id, ev[5].id, 'text').apply(score);
    score = setFiguredBass(ev[0].id, '6 4 3').apply(score);
    score = setFiguredBass(ev[5].id, '♯').apply(score);
    score = setFiguredBass(ev[7].id, '7 ♭6+').apply(score);
    const first = exportMusicXml(score);
    const { score: back, issues } = importMusicXml(first);
    expect(issues.map((i) => i.code)).toEqual([]);
    expect(pedalSpans(back)).toEqual(pedalSpans(score));
    expect(pedalSpans(back)).toEqual([[0, 2, 'line'], [2, 3, 'text'], [5, 5, 'text']]);
    expect(figures(back)).toEqual(figures(score));
    expect(validateScore(back).filter((p) => p.severity === 'error')).toEqual([]);
    expect(exportMusicXml(back).replace(/id="[^"]*"/g, '')).toBe(first.replace(/id="[^"]*"/g, ''));
  });

  it('MX5: in a piano part the pedal and the figures live on the last staff and come back there', () => {
    let score = createGrandStaffScore({ numMeasures: 1 });
    for (const [si, octave] of [[0, 5], [1, 3]] as const) {
      score.parts[0].staves[si].measures[score.measures[0].id].voices[0].events = (['C', 'D', 'E', 'F'] as const).map((s) => createNote({ pitches: [createPitch(s, octave, 0)], baseType: 'quarter' }));
    }
    const bass = eventsOf(score, 1);
    score = addPedal(score.parts[0].staves[1].id, bass[0].id, bass[3].id).apply(score);
    score = setFiguredBass(bass[1].id, '6').apply(score);
    const { score: back, issues } = importMusicXml(exportMusicXml(score));
    expect(issues.map((i) => i.code)).toEqual([]);
    expect(pedalSpans(back, 1)).toEqual([[0, 3, 'text']]);
    expect(back.parts[0].staves[0].pedals ?? []).toHaveLength(0);
    expect(figures(back, 1)).toEqual([undefined, '6', undefined, undefined]);
  });

  it('MX6: a pedal of another program on the upper staff of a piano part is put on the last staff', () => {
    const body = `<measure number="1">${ATTR2}${pedalDir('type="start" line="no" sign="yes"', 1)}${[1, 2, 3, 4].map(() => note('C', 2, '', 1)).join('')}<backup><duration>8</duration></backup>${[1, 2, 3, 4].map(() => note('C', 2, '', 2)).join('')}${pedalDir('type="stop"', 1)}</measure>`;
    const { score, issues } = importMusicXml(wrap(body));
    expect(issues.map((i) => i.code)).toEqual([]);
    expect(pedalSpans(score, 1)).toEqual([[0, 3, 'text']]);
    expect(score.parts[0].staves[0].pedals ?? []).toHaveLength(0);
    expect(validateScore(score).filter((p) => p.severity === 'error')).toEqual([]);
  });

  it('MX7: a pedal that is never released, or released without a start, is reported and the music still arrives', () => {
    const open = importMusicXml(wrap(`<measure number="1">${ATTR}${pedalDir('type="start" line="no" sign="yes"')}${fourNotes()}</measure>`));
    expect(open.issues.map((i) => i.code)).toContain('pedal-unclosed');
    expect(open.score.parts[0].staves[0].pedals ?? []).toHaveLength(0);
    expect(eventsOf(open.score)).toHaveLength(4);
    const lone = importMusicXml(wrap(`<measure number="1">${ATTR}${fourNotes()}${pedalDir('type="stop"')}</measure>`));
    expect(lone.issues.map((i) => i.code)).toContain('pedal-unclosed');
    expect(lone.score.parts[0].staves[0].pedals ?? []).toHaveLength(0);
  });

  it('MX8: a change in a file of another program closes the first pedal and opens the second on the same note', () => {
    const body = `<measure number="1">${ATTR}${pedalDir('type="start" line="yes" sign="yes"')}${note('C', 2)}${note('D', 2)}${pedalDir('type="change" line="yes" sign="yes"')}${note('E', 2)}${note('F', 2)}${pedalDir('type="stop"')}</measure>`;
    const { score, issues } = importMusicXml(wrap(body));
    expect(issues.map((i) => i.code)).toEqual([]);
    expect(pedalSpans(score)).toEqual([[0, 2, 'line'], [2, 3, 'line']]);
  });

  it('MX9: figures of another program: what fits is kept and the rest is reported once; with nothing usable the note is left plain', () => {
    const fig = (inner: string): string => `<figure>${inner}</figure>`;
    const fb = (figs: string): string => `<figured-bass>${figs}</figured-bass>`;
    const body = `<measure number="1">${ATTR}${fb(fig('<figure-number>6</figure-number>') + fig('<figure-number>4</figure-number><suffix>sharp</suffix>'))}${note('C', 2)}${fb(fig('<figure-number>20</figure-number>'))}${note('D', 2)}${fb([3, 4, 5, 6, 7].map((n) => fig(`<figure-number>${n}</figure-number>`)).join(''))}${note('E', 2)}${fb(fig('<prefix>flat-flat</prefix><figure-number>7</figure-number><suffix>plus</suffix>'))}${note('F', 2)}</measure>`;
    const { score, issues } = importMusicXml(wrap(body));
    expect(figures(score)).toEqual(['6 ♯4', undefined, '3 4 5 6', '♭♭7+']);
    expect(issues.find((i) => i.code === 'figured-bass-simplified')?.count).toBe(3);
    expect(issues.map((i) => i.code)).not.toContain('figured-bass');
    expect(validateScore(score).filter((p) => p.severity === 'error')).toEqual([]);
  });

  it('MX10: figures with no note to stand on, or a second set on the same note, are reported', () => {
    const fb = '<figured-bass><figure><figure-number>6</figure-number></figure></figured-bass>';
    const body = `<measure number="1">${ATTR}${fb}${fb}${fourNotes()}${fb}</measure>`;
    const { score, issues } = importMusicXml(wrap(body));
    expect(figures(score).filter((f) => f !== undefined)).toEqual(['6']);
    expect(issues.find((i) => i.code === 'figured-bass-unattached')?.count).toBe(2);
  });

  it('MX11: a rest can carry figures and survives the round trip', () => {
    let score = createEmptyScore({ numMeasures: 1 });
    const rest = createRest({ baseType: 'whole' });
    score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = [rest];
    score = setFiguredBass(rest.id, '7').apply(score);
    const { score: back, issues } = importMusicXml(exportMusicXml(score));
    expect(issues.map((i) => i.code)).toEqual([]);
    expect(figures(back)).toEqual(['7']);
  });
});
