// SPDX-License-Identifier: GPL-3.0-or-later
// M14-2: figured bass and pedals under the staves (layout).
import { describe, expect, it } from 'vitest';
import { createEmptyScore, createNote, createPitch, createRest } from '../../src/core/factory';
import type { NoteEvent, Score } from '../../src/core/model';
import { addPedal, setFiguredBass } from '../../src/core/notationCommands';
import { layoutScore } from '../../src/layout/layoutScore';
import type { LayoutItem } from '../../src/layout/types';
import { buildClarinetPianoPhrase } from '../fixtures/clarinetPianoOriginal';

const itemsOf = (score: Score, width = 70): LayoutItem[] => layoutScore(score, { width }).systems.flatMap((s) => s.items);
const ofType = (items: LayoutItem[], type: string): LayoutItem[] => items.filter((it) => it.type === type);
const staffIdOf = (s: Score): string => s.parts[0].staves[0].id;

/** Two measures: m. 1 has C E G C (quarters), m. 2 has four quarter rests. */
function build(): { score: Score; notes: NoteEvent[] } {
  const score = createEmptyScore({ numMeasures: 2 });
  const notes = (['C', 'E', 'G', 'C'] as const).map((s, i) => createNote({ pitches: [createPitch(s, i === 3 ? 5 : 3, 0)], baseType: 'quarter' }));
  score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = notes;
  score.parts[0].staves[0].measures[score.measures[1].id].voices[0].events = [0, 1, 2, 3].map(() => createRest({ baseType: 'quarter' }));
  return { score, notes };
}

const head = (items: LayoutItem[], id: string): LayoutItem => items.find((it) => it.eventId === id && it.glyph?.startsWith('notehead')) as LayoutItem;

describe('M14-2: figured bass layout', () => {
  it('LB1: figures stand under the staff, left-aligned with the note, the first one nearest the staff', () => {
    const { score, notes } = build();
    const marked = setFiguredBass(notes[1].id, '6 4 3').apply(score);
    const items = itemsOf(marked);
    const figs = ofType(items, 'figured-bass').filter((it) => it.eventId === notes[1].id);
    expect(figs.map((f) => f.glyph)).toEqual(['figbass6', 'figbass4', 'figbass3']);
    const h = head(items, notes[1].id);
    for (const f of figs) {
      expect(f.x).toBeCloseTo(h.x, 1);
      expect(f.y).toBeGreaterThan(4);
    }
    expect(figs[0].y).toBeLessThan(figs[1].y);
    expect(figs[1].y).toBeLessThan(figs[2].y);
  });

  it('LB2: an accidental stands left of its number, and a plus and a number of two digits follow in order', () => {
    const { score, notes } = build();
    const marked = setFiguredBass(notes[0].id, '#6 7+ 10').apply(score);
    const figs = ofType(itemsOf(marked), 'figured-bass');
    const row = (r: number): LayoutItem[] => figs.filter((f) => f.id.includes(`-fig-${r}-`)).sort((a, b) => a.x - b.x);
    expect(row(0).map((f) => f.glyph)).toEqual(['figbassSharp', 'figbass6']);
    expect(row(1).map((f) => f.glyph)).toEqual(['figbass7', 'figbassPlus']);
    expect(row(2).map((f) => f.glyph)).toEqual(['figbass1', 'figbass0']);
    expect(row(0)[1].x).toBeGreaterThan(row(0)[0].x);
  });

  it('LB3: a slash is drawn with the stroked glyph where the music font has one', () => {
    const { score, notes } = build();
    const figs = ofType(itemsOf(setFiguredBass(notes[0].id, '6\\ 8\\').apply(score)), 'figured-bass');
    expect(figs.map((f) => f.glyph)).toEqual(['figbass6Raised', 'figbass8']);
  });

  it('LB4: figures under lyrics stand below the lyric line', () => {
    const { score, notes } = build();
    const withLyric = structuredClone(score);
    (withLyric.parts[0].staves[0].measures[withLyric.measures[0].id].voices[0].events[1] as NoteEvent).lyrics = [{ verse: 1, text: 'la' }];
    const items = itemsOf(setFiguredBass(notes[1].id, '6').apply(withLyric));
    const lyric = items.find((it) => it.id.includes('lyric-') && it.eventId === notes[1].id) as LayoutItem;
    const fig = ofType(items, 'figured-bass')[0];
    expect(lyric).toBeDefined();
    expect(fig.y).toBeGreaterThan(lyric.y);
  });

  it('LB5: two neighbouring stacks never overlap and none is dropped', () => {
    const { score, notes } = build();
    let marked = setFiguredBass(notes[0].id, '#6 4 3').apply(score);
    marked = setFiguredBass(notes[1].id, '#6 4 3').apply(marked);
    marked = setFiguredBass(notes[2].id, '#6 4 3').apply(marked);
    const figs = ofType(itemsOf(marked, 25), 'figured-bass');
    expect(new Set(figs.map((f) => f.eventId)).size).toBe(3);
    const firstOf = (id: string): number => Math.min(...figs.filter((f) => f.eventId === id).map((f) => f.x));
    const lastOf = (id: string): number => Math.max(...figs.filter((f) => f.eventId === id).map((f) => f.x + (f.width ?? 0)));
    expect(firstOf(notes[1].id)).toBeGreaterThanOrEqual(lastOf(notes[0].id));
    expect(firstOf(notes[2].id)).toBeGreaterThanOrEqual(lastOf(notes[1].id));
  });

  it('LB6: a score without figures or pedals gets none of these items, and a laid-out score is not changed by laying it out again', () => {
    const { score, notes } = build();
    const plain = itemsOf(score);
    expect(ofType(plain, 'figured-bass')).toHaveLength(0);
    expect(plain.some((it) => it.type?.startsWith('pedal'))).toBe(false);
    const marked = setFiguredBass(notes[0].id, '6').apply(score);
    const a = layoutScore(marked, { width: 70 });
    const b = layoutScore(marked, { width: 70 });
    expect(JSON.stringify(a.systems)).toBe(JSON.stringify(b.systems));
    expect(a.systems[0].items.length).toBe(b.systems[0].items.length);
    expect(itemsOf(score).length).toBe(plain.length);
  });

  it('LB7: room is made for the figures: the next system moves down when a stack is tall', () => {
    const { score, notes } = build();
    const tall = setFiguredBass(notes[0].id, '9 7 5 3').apply(score);
    const plain = layoutScore(score, { width: 18 }).systems;
    const marked = layoutScore(tall, { width: 18 }).systems;
    expect(plain.length).toBeGreaterThan(1);
    expect(marked[1].y - marked[0].y).toBeGreaterThan(plain[1].y - plain[0].y);
  });
});

describe('M14-2: pedal layout', () => {
  it('PL1: the text style has "Ped." at the start and the up sign after the last event, both under the staff', () => {
    const { score, notes } = build();
    const marked = addPedal(staffIdOf(score), notes[0].id, notes[2].id).apply(score);
    const items = itemsOf(marked);
    const down = ofType(items, 'pedal-down');
    const up = ofType(items, 'pedal-up');
    expect(down.map((d) => d.glyph)).toEqual(['keyboardPedalPed']);
    expect(up.map((d) => d.glyph)).toEqual(['keyboardPedalUp']);
    expect(down[0].x).toBeCloseTo(head(items, notes[0].id).x, 1);
    expect(up[0].x).toBeGreaterThan(head(items, notes[2].id).x);
    expect(down[0].y).toBeGreaterThan(4);
    expect(up[0].y).toBeCloseTo(down[0].y, 1);
  });

  it('PL2: the line style is a horizontal line with a hook at each end, under the staff', () => {
    const { score, notes } = build();
    const items = itemsOf(addPedal(staffIdOf(score), notes[0].id, notes[2].id, 'line').apply(score));
    const lines = ofType(items, 'pedal-line');
    const horizontal = lines.filter((l) => l.y === l.y2);
    const hooks = lines.filter((l) => l.x === l.x2);
    expect(horizontal).toHaveLength(1);
    expect(hooks).toHaveLength(2);
    expect(horizontal[0].y).toBeGreaterThan(4);
    for (const h of hooks) expect(h.y2 as number).toBeLessThan(h.y);
    expect(horizontal[0].x).toBeCloseTo(head(items, notes[0].id).x, 1);
    expect(ofType(items, 'pedal-down')).toHaveLength(0);
  });

  it('PL3: a change (the second pedal starts where the first ends) puts the up sign and the next "Ped." side by side without touching', () => {
    const { score, notes } = build();
    let marked = addPedal(staffIdOf(score), notes[0].id, notes[2].id).apply(score);
    marked = addPedal(staffIdOf(score), notes[2].id, notes[3].id).apply(marked);
    const items = itemsOf(marked);
    const ups = ofType(items, 'pedal-up').sort((a, b) => a.x - b.x);
    const downs = ofType(items, 'pedal-down').sort((a, b) => a.x - b.x);
    expect(ups).toHaveLength(2);
    expect(downs).toHaveLength(2);
    expect(ups[0].x).toBeCloseTo(head(items, notes[2].id).x, 1);
    expect(downs[1].x).toBeGreaterThanOrEqual(ups[0].x + (ups[0].width ?? 0));
  });

  it('PL4: a pedal over a system break has "Ped." in the first system and the up sign in the last', () => {
    const { score, notes } = build();
    const last = score.parts[0].staves[0].measures[score.measures[1].id].voices[0].events[3];
    const marked = addPedal(staffIdOf(score), notes[0].id, last.id).apply(score);
    const result = layoutScore(marked, { width: 18 });
    expect(result.systems.length).toBeGreaterThan(1);
    const downSys = result.systems.findIndex((s) => s.items.some((it) => it.type === 'pedal-down'));
    const upSys = result.systems.findIndex((s) => s.items.some((it) => it.type === 'pedal-up'));
    expect(downSys).toBe(0);
    expect(upSys).toBe(result.systems.length - 1);
  });

  it('PL5: on a grand staff the pedal belongs to the staff it was put on and stands under its notes', () => {
    const score = buildClarinetPianoPhrase();
    const lower = score.parts[1].staves[1];
    const events = score.measures.flatMap((m) => lower.measures[m.id].voices[0].events);
    const marked = addPedal(lower.id, events[0].id, events[events.length - 1].id).apply(score);
    const result = layoutScore(marked, { width: 100 });
    const down = result.systems.flatMap((s) => s.items).filter((it) => it.type === 'pedal-down');
    expect(down.length).toBeGreaterThan(0);
    for (const d of down) expect(d.staffId).toBe(lower.id);
    const sys = result.systems[0];
    const lowerBottom = Math.max(...sys.items.filter((it) => it.staffId === lower.id && it.eventId).map((it) => it.y));
    expect(down[0].y).toBeGreaterThan(lowerBottom);
  });
});
