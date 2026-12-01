// SPDX-License-Identifier: GPL-3.0-or-later
// M10-2: layout of text marks, bowing signs and rehearsal marks.
import { describe, expect, it } from 'vitest';
import { setRehearsal, setTempo } from '../../src/core/commands';
import { createEmptyScore, createGrandStaffScore, createNote, createPitch } from '../../src/core/factory';
import type { NoteEvent, Score, TextMark } from '../../src/core/model';
import { setTextMarks, toggleBowing } from '../../src/core/notationCommands';
import { estimateMarkWidth } from '../../src/layout/markLayout';
import { layoutScore } from '../../src/layout/layoutScore';
import type { LayoutItem } from '../../src/layout/types';

function build(staffIndex = 0): { score: Score; notes: NoteEvent[] } {
  const score = staffIndex === 0 ? createEmptyScore({ numMeasures: 2 }) : createGrandStaffScore({ numMeasures: 2 });
  const notes = (['C', 'D', 'E', 'F'] as const).map((s) => createNote({ pitches: [createPitch(s, 5, 0)], baseType: 'quarter' }));
  score.parts[0].staves[staffIndex].measures[score.measures[0].id].voices[0].events = notes;
  return { score, notes };
}
const mark = (text: string, extra: Partial<TextMark> = {}): TextMark => ({ text, style: 'expression', placement: 'above', ...extra });
const itemsOf = (score: Score): LayoutItem[] => layoutScore(score, { width: 300 }).systems.flatMap((s) => s.items);
const find = (items: LayoutItem[], id: string): LayoutItem | undefined => items.find((it) => it.id === id);

describe('M10-2: text marks, bowing and rehearsal marks in the layout', () => {
  it('ML1: an expression mark above a note is an italic text item above the staff, centred on the note', () => {
    const { score, notes } = build();
    const s = setTextMarks(notes[1].id, [mark('dolce')]).apply(score);
    const items = itemsOf(s);
    const t = find(items, `${notes[1].id}-text-0`)!;
    const head = items.find((it) => it.eventId === notes[1].id && it.glyph?.startsWith('notehead'))!;
    expect(t.kind).toBe('text');
    expect(t.text).toBe('dolce');
    expect(t.fontStyle).toBe('italic');
    expect(t.y).toBeLessThan(0);
    const centre = t.x + estimateMarkWidth('dolce') / 2;
    expect(Math.abs(centre - (head.x + 0.6))).toBeLessThan(0.8);
  });

  it('ML2: a mark below the staff sits under it, plain text is upright', () => {
    const { score, notes } = build();
    const s = setTextMarks(notes[0].id, [mark('Allegro', { style: 'plain', placement: 'below' })]).apply(score);
    const t = find(itemsOf(s), `${notes[0].id}-text-0`)!;
    expect(t.y).toBeGreaterThan(4);
    expect(t.fontStyle).toBe('normal');
  });

  it('ML3: two long marks on neighbouring notes never overlap', () => {
    const { score, notes } = build();
    let s = setTextMarks(notes[0].id, [mark('poco a poco cresc.')]).apply(score);
    s = setTextMarks(notes[1].id, [mark('molto espressivo')]).apply(s);
    const items = itemsOf(s);
    const a = find(items, `${notes[0].id}-text-0`)!;
    const b = find(items, `${notes[1].id}-text-0`)!;
    expect(a.y).toBe(b.y);
    expect(b.x).toBeGreaterThanOrEqual(a.x + estimateMarkWidth('poco a poco cresc.'));
  });

  it('ML4: several marks on one note stack upwards', () => {
    const { score, notes } = build();
    const s = setTextMarks(notes[0].id, [mark('dolce'), mark('pizz.', { style: 'technique' })]).apply(score);
    const items = itemsOf(s);
    const a = find(items, `${notes[0].id}-text-0`)!;
    const b = find(items, `${notes[0].id}-text-1`)!;
    expect(b.y).toBeLessThan(a.y);
    expect(a.y - b.y).toBeGreaterThan(1.3);
  });

  it('ML5: a bowing sign is a glyph above the note and the text of the same note stacks above it', () => {
    const { score, notes } = build();
    let s = toggleBowing(notes[0].id, 'down').apply(score);
    s = toggleBowing(notes[1].id, 'up').apply(s);
    s = setTextMarks(notes[0].id, [mark('arco', { style: 'technique' })]).apply(s);
    const items = itemsOf(s);
    const down = find(items, `${notes[0].id}-bowing`)!;
    const up = find(items, `${notes[1].id}-bowing`)!;
    const text = find(items, `${notes[0].id}-text-0`)!;
    expect(down.glyph).toBe('stringsDownBow');
    expect(up.glyph).toBe('stringsUpBow');
    expect(down.y).toBeLessThan(0);
    expect(text.y).toBeLessThan(down.y - 1.2);
  });

  it('ML6: a mark above an ornament and a fermata is lifted over them', () => {
    const { score, notes } = build();
    const plain = setTextMarks(notes[0].id, [mark('dolce')]).apply(score);
    const lifted = structuredClone(plain);
    const ev = lifted.parts[0].staves[0].measures[lifted.measures[0].id].voices[0].events[0] as NoteEvent;
    ev.ornament = 'trill';
    ev.fermata = 'above';
    const y0 = find(itemsOf(plain), `${notes[0].id}-text-0`)!.y;
    const y1 = find(itemsOf(lifted), `${notes[0].id}-text-0`)!.y;
    expect(y1).toBeLessThan(y0 - 3);
  });

  it('ML7: a rehearsal mark is a bold text in a four-line box above the staff, above the tempo text when both exist', () => {
    const { score } = build();
    const id = score.measures[0].id;
    const s = setRehearsal(id, 'A').apply(score);
    const items = itemsOf(s);
    const t = find(items, `rehearsal-${id}`)!;
    expect(t.text).toBe('A');
    expect(t.fontWeight).toBe('bold');
    expect(t.y).toBeLessThan(0);
    const edges = items.filter((it) => it.id.startsWith('rehearsal-box-'));
    expect(edges).toHaveLength(4);
    const withTempo = setTempo(0, { bpm: 90, beatUnit: 1, tempoText: 'Andante' }).apply(s);
    const items2 = itemsOf(withTempo);
    const tempo = items2.find((it) => it.id === `tempo-text-${id}`)!;
    expect(find(items2, `rehearsal-${id}`)!.y).toBeLessThan(tempo.y - 1.2);
  });

  it('ML8: layout follows edits of the rehearsal mark and of the tempo (system cache key)', () => {
    const { score } = build();
    const id = score.measures[0].id;
    const a = setRehearsal(id, 'A').apply(score);
    expect(find(itemsOf(a), `rehearsal-${id}`)!.text).toBe('A');
    const b = setRehearsal(id, 'B').apply(a);
    expect(find(itemsOf(b), `rehearsal-${id}`)!.text).toBe('B');
    const c = setRehearsal(id, undefined).apply(b);
    expect(find(itemsOf(c), `rehearsal-${id}`)).toBeUndefined();
    const t1 = setTempo(0, { bpm: 60, beatUnit: 1 }).apply(score);
    const t2 = setTempo(0, { bpm: 120, beatUnit: 1 }).apply(t1);
    expect(itemsOf(t1).find((it) => it.id === `tempo-bpm-${id}`)!.text).toContain('60');
    expect(itemsOf(t2).find((it) => it.id === `tempo-bpm-${id}`)!.text).toContain('120');
  });

  it('ML9: in a grand staff a mark above the lower staff widens the gap between the staves', () => {
    const { score, notes } = build(1);
    const base = layoutScore(score, { width: 300 }).systems[0];
    const marked = layoutScore(setTextMarks(notes[0].id, [mark('dolce')]).apply(score), { width: 300 }).systems[0];
    expect(marked.staves[1].y - marked.staves[0].y).toBeGreaterThanOrEqual(base.staves[1].y - base.staves[0].y);
    const t = marked.items.find((it) => it.id === `${notes[0].id}-text-0`)!;
    expect(t.staffId).toBe(marked.staves[1].id);
    expect(marked.staves[1].items.some((it) => it.id === t.id)).toBe(true);
  });

  it('ML10: a one letter rehearsal box is square', () => {
    const { score } = build();
    const id = score.measures[0].id;
    const items = itemsOf(setRehearsal(id, 'A').apply(score));
    const w = find(items, `rehearsal-box-top-${id}`)!;
    const h = find(items, `rehearsal-box-left-${id}`)!;
    expect(Math.abs((w.x2 ?? 0) - w.x - ((h.y2 ?? 0) - h.y))).toBeLessThan(0.01);
  });

  it('ML11: a rehearsal box is lifted above a note that reaches up into it', () => {
    const { score } = build();
    const second = score.measures[1].id;
    const high = createNote({ pitches: [createPitch('A', 6, 0)], baseType: 'quarter' });
    const rest = [0, 1, 2].map(() => createNote({ pitches: [createPitch('C', 5, 0)], baseType: 'quarter' }));
    const plainScore = structuredClone(score);
    const low = createNote({ pitches: [createPitch('C', 5, 0)], baseType: 'quarter' });
    plainScore.parts[0].staves[0].measures[second].voices[0].events = [low, ...rest];
    score.parts[0].staves[0].measures[second].voices[0].events = [high, ...rest];
    const lifted = find(itemsOf(setRehearsal(second, 'A').apply(score)), `rehearsal-box-bottom-${second}`)!;
    const plain = find(itemsOf(setRehearsal(second, 'A').apply(plainScore)), `rehearsal-box-bottom-${second}`)!;
    expect(lifted.y).toBeLessThan(plain.y - 1);
  });

  it('ML12: a rehearsal box inside a system is centred on the barline that opens its measure', () => {
    const { score } = build();
    const first = score.measures[0].id;
    const second = score.measures[1].id;
    const items = itemsOf(setRehearsal(second, 'B').apply(score));
    const bar = find(items, `barline-${first}`)!;
    const top = find(items, `rehearsal-box-top-${second}`)!;
    expect(Math.abs((top.x + (top.x2 ?? 0)) / 2 - bar.x)).toBeLessThan(0.3);
  });
});
