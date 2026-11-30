// SPDX-License-Identifier: GPL-3.0-or-later
// M10-6: acceptance. The Méditation excerpts carry their rehearsal marks and down-bows, a small original phrase carries
// every kind of mark; all of it reaches the layout, the print renderer, MusicXML and ABC.
import { describe, expect, it } from 'vitest';
import type { NoteEvent, Score, ScoreEvent } from '../../src/core/model';
import { validateScore } from '../../src/core/validate';
import { exportAbc } from '../../src/io/abc/export';
import { importAbc } from '../../src/io/abc/import';
import { exportMusicXml } from '../../src/io/musicxml/export';
import { importMusicXml } from '../../src/io/musicxml/import';
import { layoutScore } from '../../src/layout/layoutScore';
import { renderSvgToString } from '../../src/render/renderSvg';
import { buildBreidenbachMeditationMm13to21 } from '../fixtures/breidenbachMeditationMm13to21';
import { buildBreidenbachMeditationMm148to153 } from '../fixtures/breidenbachMeditationMm148to153';
import { buildTextMarksPhrase } from '../fixtures/textMarksOriginal';

const events = (s: Score, m: number): ScoreEvent[] => s.parts[0].staves[0].measures[s.measures[m].id].voices[0].events;
const rehearsals = (s: Score): Array<string | undefined> => s.measures.map((m) => m.rehearsal);
const marksOf = (s: Score): unknown[] => s.measures.flatMap((_, m) => events(s, m).map((e) => [e.texts, e.kind === 'note' ? e.bowing : undefined]));

describe('M10-6: acceptance of text marks, rehearsal marks and bowing', () => {
  it('AC1: the Meditation excerpts have the rehearsal marks A (m. 17) and P (m. 150) and the down-bows on C2 in mm. 148 and 149', () => {
    const a = buildBreidenbachMeditationMm13to21();
    expect(rehearsals(a)).toEqual([undefined, undefined, undefined, undefined, 'A', undefined, undefined, undefined, undefined]);
    const b = buildBreidenbachMeditationMm148to153();
    expect(rehearsals(b)).toEqual([undefined, undefined, 'P', undefined, undefined, undefined]);
    expect((events(b, 0)[0] as NoteEvent).bowing).toBe('down');
    expect((events(b, 1)[0] as NoteEvent).bowing).toBe('down');
    expect((events(b, 0)[2] as NoteEvent).bowing).toBeUndefined();
    for (const s of [a, b, buildTextMarksPhrase()]) expect(validateScore(s).filter((p) => p.severity === 'error')).toEqual([]);
  });

  it('AC2: the layout draws the rehearsal boxes, the bows and the texts, and the print renderer (page view, PDF) draws them too', () => {
    const items = (s: Score) => layoutScore(s, { width: 300 }).systems.flatMap((x) => x.items);
    const b = items(buildBreidenbachMeditationMm148to153());
    expect(b.filter((i) => i.glyph === 'stringsDownBow')).toHaveLength(2);
    expect(b.find((i) => i.kind === 'text' && i.text === 'P')?.fontWeight).toBe('bold');
    expect(items(buildBreidenbachMeditationMm13to21()).some((i) => i.kind === 'text' && i.text === 'A')).toBe(true);
    const phrase = buildTextMarksPhrase();
    const svg = renderSvgToString(layoutScore(phrase, { width: 300 }), { staffSpacePx: 10 });
    for (const word of ['dolce', 'poco a poco cresc.', 'pizz.', 'arco']) expect(svg).toContain(word);
    expect(svg).toContain('font-style="italic"');
    expect(items(phrase).filter((i) => i.glyph === 'stringsUpBow')).toHaveLength(1);
  });

  it('AC3: all three fixtures survive MusicXML export and import with the same texts, bowing and rehearsal marks', () => {
    for (const build of [buildBreidenbachMeditationMm13to21, buildBreidenbachMeditationMm148to153, buildTextMarksPhrase]) {
      const original = build();
      const { score } = importMusicXml(exportMusicXml(original));
      expect(rehearsals(score)).toEqual(rehearsals(original));
      expect(marksOf(score)).toEqual(marksOf(original));
    }
  });

  it('AC4: the marks phrase keeps its texts and bowing through ABC; the rehearsal marks come back as texts above their first note', () => {
    const original = buildTextMarksPhrase();
    const { score } = importAbc(exportAbc(original));
    const texts = (s: Score, m: number): string[] => (events(s, m)[0].texts ?? []).map((t) => t.text);
    expect(texts(score, 0)).toEqual(['A', 'dolce']);
    expect(texts(score, 2)).toEqual(['B', 'pizz.']);
    expect((events(score, 0) as NoteEvent[]).map((e) => e.bowing)).toEqual([undefined, 'down', 'up', 'down']);
    expect(events(score, 2)[0].texts?.[1].style).toBe('technique');
  });
});
