// SPDX-License-Identifier: GPL-3.0-or-later
// M9-3: MusicXML export of marks: slurs, articulations, dynamics, hairpins, fermatas, ornaments, phrase marks, grace
// notes, lyrics, page setup and credits. Counts are taken from the model, so a fixture that gains a mark is checked too.
import { describe, expect, it } from 'vitest';
import { cycleFermata, setPageSetup, togglePhraseMark, toggleOrnament, setScoreMetadata } from '../../src/core/commands';
import type { Score, ScoreEvent } from '../../src/core/model';
import { defaultPageSetup } from '../../src/core/pageSetup';
import { exportMusicXml } from '../../src/io/musicxml/export';
import { findChild, findChildren, parseXml, textContent, type XmlElement } from '../../src/io/xml/xml';
import { buildBachBwv140KeyboardMm1to6, buildBachBwv140Mm1to6 } from '../fixtures/bachBwv140Mm1to6';
import { buildBeethovenOp18No1Mm1to8 } from '../fixtures/beethovenOp18No1Mm1to8';
import { buildBreidenbachMeditationMm13to21 } from '../fixtures/breidenbachMeditationMm13to21';
import { buildBreidenbachMeditationMm148to153 } from '../fixtures/breidenbachMeditationMm148to153';
import { buildBwv772Mm1to7 } from '../fixtures/bwv772Mm1to7';
import { buildHoffstetterSerenadeMm0to8 } from '../fixtures/hoffstetterSerenadeMm0to8';
import { buildK545Mm1to7 } from '../fixtures/mozartK545Mm1to7';
import { buildSchubertD547Mm1to5 } from '../fixtures/schubertD547Mm1to5';

const FIXTURES: Array<() => Score> = [
  buildBeethovenOp18No1Mm1to8,
  buildBachBwv140Mm1to6,
  buildBachBwv140KeyboardMm1to6,
  buildSchubertD547Mm1to5,
  buildK545Mm1to7,
  buildBwv772Mm1to7,
  buildBreidenbachMeditationMm13to21,
  buildBreidenbachMeditationMm148to153,
  buildHoffstetterSerenadeMm0to8,
];

const all = (e: XmlElement, name: string, out: XmlElement[] = []): XmlElement[] => {
  if (e.name === name) out.push(e);
  for (const c of e.children) if (typeof c !== 'string') all(c, name, out);
  return out;
};
const xml = (score: Score): XmlElement => parseXml(exportMusicXml(score));
const events = (score: Score): ScoreEvent[] =>
  score.parts.flatMap((p) => p.staves.flatMap((st) => Object.values(st.measures).flatMap((sm) => sm.voices.flatMap((v) => v.events))));
const count = (score: Score, pick: (ev: ScoreEvent) => number): number => events(score).reduce((t, ev) => t + pick(ev), 0);

describe('M9-3: MusicXML export of marks', () => {
  it('XK1: slurs: as many starts as stops, from the model, and no number is open twice at once', () => {
    let total = 0;
    for (const build of FIXTURES) {
      const score = build();
      const slurs = score.parts.reduce((t, p) => t + p.staves.reduce((u, st) => u + (st.slurs?.length ?? 0), 0), 0);
      const root = xml(score);
      const slurEls = all(root, 'slur');
      expect(slurEls.filter((s) => s.attrs.type === 'start')).toHaveLength(slurs);
      expect(slurEls.filter((s) => s.attrs.type === 'stop')).toHaveLength(slurs);
      total += slurs;
      for (const part of findChildren(root, 'part')) {
        const open = new Set<string>();
        for (const s of all(part, 'slur')) {
          if (s.attrs.type === 'start') {
            expect(open.has(s.attrs.number)).toBe(false);
            open.add(s.attrs.number);
          } else open.delete(s.attrs.number);
        }
        expect(open.size).toBe(0);
      }
    }
    expect(total).toBeGreaterThan(30);
  });

  it('XK2: dynamics and articulations: written once per mark, in a direction before the note and in notations', () => {
    const fixtures = FIXTURES.map((b) => b());
    let dyn = 0;
    let acc = 0;
    for (const score of fixtures) {
      const root = xml(score);
      const dynamics = count(score, (ev) => (ev.kind === 'note' && ev.dynamic ? 1 : 0));
      expect(all(root, 'dynamics')).toHaveLength(dynamics);
      for (const kind of ['staccato', 'tenuto', 'accent', 'marcato'] as const) {
        const n = count(score, (ev) => (ev.kind === 'note' && ev.articulations.includes(kind) ? 1 : 0));
        expect(all(root, kind === 'marcato' ? 'strong-accent' : kind)).toHaveLength(n);
      }
      dyn += dynamics;
      acc += count(score, (ev) => (ev.kind === 'note' && ev.articulations.includes('accent') ? 1 : 0));
    }
    expect(dyn).toBeGreaterThan(8);
    expect(acc).toBeGreaterThanOrEqual(4);
    const med = xml(buildBreidenbachMeditationMm148to153());
    const first = all(med, 'dynamics')[0];
    expect(first.children).toHaveLength(1);
    expect((first.children[0] as XmlElement).name).toBe('ff');
  });

  it('XK3: hairpins: a wedge start and a stop with the same number, the stop after the start, types from the model', () => {
    let total = 0;
    for (const build of FIXTURES) {
      const score = build();
      const hairpins = score.parts.flatMap((p) => p.staves.flatMap((st) => st.hairpins ?? []));
      const wedges = all(xml(score), 'wedge');
      expect(wedges.filter((w) => w.attrs.type !== 'stop')).toHaveLength(hairpins.length);
      expect(wedges.filter((w) => w.attrs.type === 'stop')).toHaveLength(hairpins.length);
      expect(wedges.filter((w) => w.attrs.type === 'diminuendo')).toHaveLength(hairpins.filter((h) => h.type === 'diminuendo').length);
      const open = new Set<string>();
      for (const w of wedges) {
        if (w.attrs.type === 'stop') {
          expect(open.has(w.attrs.number)).toBe(true);
          open.delete(w.attrs.number);
        } else open.add(w.attrs.number);
      }
      total += hairpins.length;
    }
    expect(total).toBeGreaterThanOrEqual(5);
  });

  it('XK4: fermata, ornament and phrase marks: upright for above, inverted for below, trill-mark, breath-mark and caesura', () => {
    let score = buildHoffstetterSerenadeMm0to8();
    const notes = events(score).filter((e) => e.kind === 'note');
    score = cycleFermata(notes[0].id).apply(score);
    score = cycleFermata(notes[1].id).apply(score);
    score = cycleFermata(notes[1].id).apply(score);
    score = toggleOrnament(notes[2].id, 'trill').apply(score);
    score = toggleOrnament(notes[3].id, 'turn').apply(score);
    score = togglePhraseMark(notes[4].id, 'breath').apply(score);
    score = togglePhraseMark(notes[5].id, 'caesura').apply(score);
    const root = xml(score);
    expect(all(root, 'fermata').map((f) => f.attrs.type)).toEqual(['upright', 'inverted']);
    expect(all(root, 'trill-mark')).toHaveLength(1);
    expect(all(root, 'turn')).toHaveLength(1);
    expect(all(root, 'breath-mark')).toHaveLength(1);
    expect(all(root, 'caesura')).toHaveLength(1);
    const k545 = buildK545Mm1to7();
    expect(all(xml(k545), 'trill-mark').length + all(xml(k545), 'mordent').length + all(xml(k545), 'turn').length).toBe(
      count(k545, (ev) => (ev.kind === 'note' && ev.ornament ? 1 : 0))
    );
  });

  it('XK5: grace notes: a grace element with no duration before the main note, slash for an acciaccatura', () => {
    const score = buildSchubertD547Mm1to5();
    const graces = count(score, (ev) => (ev.kind === 'note' ? (ev.graces?.length ?? 0) : 0));
    expect(graces).toBeGreaterThanOrEqual(1);
    const root = xml(score);
    const graceNotes = all(root, 'note').filter((n) => findChild(n, 'grace'));
    expect(graceNotes).toHaveLength(graces);
    for (const g of graceNotes) expect(findChild(g, 'duration')).toBeUndefined();
    const model = score.parts.flatMap((p) => p.staves.flatMap((st) => Object.values(st.measures).flatMap((sm) => sm.voices.flatMap((v) => v.events))));
    const slashed = model.reduce((t, ev) => t + (ev.kind === 'note' ? (ev.graces ?? []).filter((g) => g.kind === 'acciaccatura').length : 0), 0);
    expect(graceNotes.filter((g) => findChild(g, 'grace')?.attrs.slash === 'yes')).toHaveLength(slashed);
  });

  it('XK6: lyrics: verse numbers, syllabic single, begin, middle and end, and a melisma written as extend start and stop', () => {
    const score = buildSchubertD547Mm1to5();
    const root = xml(score);
    const lyrics = all(root, 'lyric');
    const modelCount = [1, 2].map((v) => count(score, (ev) => (ev.kind === 'note' ? (ev.lyrics ?? []).filter((l) => l.verse === v).length : 0)));
    expect(lyrics.filter((l) => l.attrs.number === '1' && findChild(l, 'text'))).toHaveLength(modelCount[0]);
    expect(lyrics.filter((l) => l.attrs.number === '2' && findChild(l, 'text'))).toHaveLength(modelCount[1]);
    const v1 = lyrics.filter((l) => l.attrs.number === '1' && findChild(l, 'text'));
    const texts = v1.map((l) => `${textContent(findChild(l, 'text') as XmlElement)}/${textContent(findChild(l, 'syllabic') as XmlElement)}`);
    expect(texts.slice(0, 5)).toEqual(['Du/single', 'hol/begin', 'de/end', 'Kunst,/single', 'in/single']);
    expect(texts).toContain('grau/begin');
    expect(texts[texts.length - 1]).toBe('en/end');
    const extendTypes = all(root, 'extend').map((e) => e.attrs.type);
    expect(extendTypes.filter((t) => t === 'start')).toHaveLength(extendTypes.filter((t) => t === 'stop').length);
    for (const verse of [1, 2]) {
      const withText = lyrics.filter((l) => l.attrs.number === String(verse) && findChild(l, 'text'));
      expect(withText.every((l) => l.children.every((c) => typeof c !== 'string'))).toBe(true);
    }
  });

  it('XK7: the page layout and scaling are written in tenths of the staff height; A4 at 7 mm is 1200 x 1697.14', () => {
    const root = xml(buildK545Mm1to7());
    const defaults = findChild(root, 'defaults') as XmlElement;
    const scaling = findChild(defaults, 'scaling') as XmlElement;
    expect(textContent(findChild(scaling, 'millimeters') as XmlElement)).toBe('7');
    expect(textContent(findChild(scaling, 'tenths') as XmlElement)).toBe('40');
    const layout = findChild(defaults, 'page-layout') as XmlElement;
    expect(textContent(findChild(layout, 'page-width') as XmlElement)).toBe('1200');
    expect(textContent(findChild(layout, 'page-height') as XmlElement)).toBe('1697.14');
    const margins = findChild(layout, 'page-margins') as XmlElement;
    expect(textContent(findChild(margins, 'left-margin') as XmlElement)).toBe(String(Math.round(((15 * 40) / 7) * 100) / 100));
    const a5 = xml(setPageSetup({ ...defaultPageSetup(), paper: 'A5', orientation: 'landscape' }).apply(buildK545Mm1to7()));
    expect(textContent(findChild(findChild(findChild(a5, 'defaults') as XmlElement, 'page-layout') as XmlElement, 'page-width') as XmlElement)).toBe('1200');
  });

  it('XK8: credits: title, subtitle, composer and arranger when they are set, each with a position and justification', () => {
    const score = setScoreMetadata({ title: 'Serenade', composer: 'R. Hoffstetter', subtitle: 'flute', arranger: 'M. K.' }).apply(buildHoffstetterSerenadeMm0to8());
    const credits = findChildren(xml(score), 'credit').map((c) => `${textContent(findChild(c, 'credit-type') as XmlElement)}:${textContent(findChild(c, 'credit-words') as XmlElement)}`);
    expect(credits).toEqual(['title:Serenade', 'subtitle:flute', 'composer:R. Hoffstetter', 'arranger:M. K.']);
    // every credit has a position and a justification, so programs do not draw them on top of each other
    const words = findChildren(xml(score), 'credit').map((c) => findChild(c, 'credit-words') as XmlElement);
    expect(words.map((w) => w.attrs.justify)).toEqual(['center', 'center', 'right', 'right']);
    expect(words[0].attrs['default-x']).toBe('600');
    expect(words[0].attrs['default-y']).toBe('1611.43');
    expect(words[2].attrs['default-x']).toBe('1114.29');
    const ys = words.map((w) => Number(w.attrs['default-y']));
    expect(ys[0]).toBeGreaterThan(ys[1]);
    expect(ys[1]).toBeGreaterThan(ys[2]);
    expect(ys[2]).toBeGreaterThan(ys[3]);
    expect(findChildren(xml(buildK545Mm1to7()), 'credit').length).toBeGreaterThanOrEqual(1);
  });
});
