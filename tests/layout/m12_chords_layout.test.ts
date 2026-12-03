// SPDX-License-Identifier: GPL-3.0-or-later
// M12-2: layout of chord symbols and fingering numbers.
import { describe, expect, it } from 'vitest';
import { setRehearsal } from '../../src/core/commands';
import { createEmptyScore, createGrandStaffScore, createNote, createPitch } from '../../src/core/factory';
import type { NoteEvent, Score, TextMark } from '../../src/core/model';
import { setChordSymbol, setFingering, setTextMarks, toggleBowing } from '../../src/core/notationCommands';
import { layoutScore } from '../../src/layout/layoutScore';
import { estimateMarkWidth } from '../../src/layout/markLayout';
import type { LayoutItem } from '../../src/layout/types';

function build(grand = false): { score: Score; notes: NoteEvent[] } {
  const score = grand ? createGrandStaffScore({ numMeasures: 2 }) : createEmptyScore({ numMeasures: 2 });
  const notes = (['C', 'D', 'E', 'F'] as const).map((s) => createNote({ pitches: [createPitch(s, 5, 0)], baseType: 'quarter' }));
  score.parts[0].staves[grand ? 1 : 0].measures[score.measures[0].id].voices[0].events = notes;
  if (grand) score.parts[0].staves[1].clef = { sign: 'F', line: 4 };
  return { score, notes };
}
const mark = (text: string): TextMark => ({ text, style: 'expression', placement: 'above' });
const itemsOf = (score: Score): LayoutItem[] => layoutScore(score, { width: 300 }).systems.flatMap((s) => s.items);
const find = (items: LayoutItem[], id: string): LayoutItem | undefined => items.find((it) => it.id === id);
const headOf = (items: LayoutItem[], id: string): LayoutItem => items.find((it) => it.eventId === id && it.glyph?.startsWith('notehead')) as LayoutItem;

describe('M12-2: chord symbols and fingering in the layout', () => {
  it('CL1: a chord symbol is an upright text item above the staff, left-aligned with its note column', () => {
    const { score, notes } = build();
    const s = setChordSymbol(notes[1].id, 'D#m').apply(score);
    const items = itemsOf(s);
    const c = find(items, `${notes[1].id}-chord`)!;
    const head = headOf(items, notes[1].id);
    expect(c.kind).toBe('text');
    expect(c.text).toBe('D♯m');
    expect(c.type).toBe('chord-symbol');
    expect(c.fontStyle).toBe('normal');
    expect(c.textAnchor).toBe('start');
    expect(c.y).toBeLessThan(0);
    expect(Math.abs(c.x - head.x)).toBeLessThan(0.5);
  });

  it('CL2: a chord symbol sits above a high note and above the text marks of lower rows, which stack above it', () => {
    const { score, notes } = build();
    let s = createEmptyScore({ numMeasures: 1 });
    const high = createNote({ pitches: [createPitch('A', 6, 0)], baseType: 'quarter' });
    const low = createNote({ pitches: [createPitch('C', 5, 0)], baseType: 'quarter' });
    s.parts[0].staves[0].measures[s.measures[0].id].voices[0].events = [high, low, low, low].map((n, i) => (i === 0 ? n : { ...n, id: `x${i}` }));
    s = setChordSymbol(high.id, 'Am').apply(s);
    const items = itemsOf(s);
    const c = find(items, `${high.id}-chord`)!;
    const h = headOf(items, high.id);
    expect(c.y).toBeLessThan(h.y - 1);
    // text mark on the same note stacks above the chord symbol
    const withText = setTextMarks(notes[0].id, [mark('dolce')]).apply(setChordSymbol(notes[0].id, 'C').apply(score));
    const it2 = itemsOf(withText);
    const chord = find(it2, `${notes[0].id}-chord`)!;
    const text = find(it2, `${notes[0].id}-text-0`)!;
    expect(text.y).toBeLessThan(chord.y);
  });

  it('CL3: a bowing sign stays closest to the note, the chord symbol is above it', () => {
    const { score, notes } = build();
    const s = setChordSymbol(notes[0].id, 'C').apply(toggleBowing(notes[0].id, 'down').apply(score));
    const items = itemsOf(s);
    expect(find(items, `${notes[0].id}-chord`)!.y).toBeLessThan(find(items, `${notes[0].id}-bowing`)!.y);
  });

  it('CL4: two long chord symbols on neighbouring notes never overlap', () => {
    const { score, notes } = build();
    let s = setChordSymbol(notes[0].id, 'F#m7b5/C').apply(score);
    s = setChordSymbol(notes[1].id, 'C7(b9)').apply(s);
    const items = itemsOf(s);
    const a = find(items, `${notes[0].id}-chord`)!;
    const b = find(items, `${notes[1].id}-chord`)!;
    expect(a.y).toBe(b.y);
    expect(b.x).toBeGreaterThanOrEqual(a.x + estimateMarkWidth(a.text ?? '', 1.7, 0.55));
  });

  it('CL5: a chord symbol on a rest is placed over the rest', () => {
    const s = createEmptyScore({ numMeasures: 1 });
    const rest = s.parts[0].staves[0].measures[s.measures[0].id].voices[0].events[0];
    const marked = setChordSymbol(rest.id, 'N.C.').apply(s);
    const c = find(itemsOf(marked), `${rest.id}-chord`);
    expect(c?.text).toBe('N.C.');
    expect(c!.y).toBeLessThan(0);
  });

  it('CL6: the rehearsal box is lifted above a long chord symbol that runs under it', () => {
    const { score, notes } = build();
    // The box of measure 2 is centred on the bar line; the symbol of the last note of measure 1 reaches across it.
    const plain = setRehearsal(score.measures[1].id, 'A').apply(score);
    const marked = setChordSymbol(notes[3].id, 'F#m7b5/C').apply(plain);
    const boxTop = (sc: Score): number => Math.min(...itemsOf(sc).filter((it) => it.id.startsWith('rehearsal-box-top')).map((it) => it.y));
    expect(boxTop(marked)).toBeLessThan(boxTop(plain));
    const chord = find(itemsOf(marked), `${notes[3].id}-chord`)!;
    const boxBottom = Math.max(...itemsOf(marked).filter((it) => it.id.startsWith('rehearsal-box-bottom')).map((it) => it.y));
    expect(boxBottom).toBeLessThanOrEqual(chord.y - 1.7 + 0.01);
  });

  it('CL7: the finger of a single note is a music-font digit above the note, centred on the notehead', () => {
    const { score, notes } = build();
    const s = setFingering(notes[2].id, 0, 3).apply(score);
    const items = itemsOf(s);
    const f = find(items, `${notes[2].id}-finger-0`)!;
    const head = headOf(items, notes[2].id);
    expect(f.kind).toBe('glyph');
    expect(f.glyph).toBe('fingering3');
    expect(f.type).toBe('finger');
    expect(f.y).toBeLessThan(head.y - 0.4);
    expect(Math.abs(f.x + 0.45 - (head.x + 0.59))).toBeLessThan(0.1);
  });

  it('CL8: on a bass-clef staff the finger sits below the note', () => {
    const { score, notes } = build(true);
    const s = setFingering(notes[0].id, 0, 1).apply(score);
    const items = itemsOf(s);
    const f = find(items, `${notes[0].id}-finger-0`)!;
    const head = headOf(items, notes[0].id);
    expect(f.glyph).toBe('fingering1');
    expect(f.y).toBeGreaterThan(head.y + 0.4);
  });

  it('CL9: the fingers of a chord stand left of their own noteheads, each at the height of its tone', () => {
    const score = createEmptyScore({ numMeasures: 1 });
    const chord = createNote({ pitches: [createPitch('E', 4, 0), createPitch('G', 4, 0), createPitch('C', 5, 0)], baseType: 'half' });
    score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = [chord, createNote({ pitches: [createPitch('C', 5, 0)], baseType: 'half' })];
    let s = setFingering(chord.id, 0, 1).apply(score);
    s = setFingering(chord.id, 2, 5).apply(s);
    const items = itemsOf(s);
    const heads = items.filter((it) => it.eventId === chord.id && it.glyph?.startsWith('notehead'));
    expect(heads).toHaveLength(3);
    const lowest = heads.reduce((a, b) => (a.y > b.y ? a : b));
    const highest = heads.reduce((a, b) => (a.y < b.y ? a : b));
    const f0 = find(items, `${chord.id}-finger-0`)!;
    const f2 = find(items, `${chord.id}-finger-2`)!;
    expect(find(items, `${chord.id}-finger-1`)).toBeUndefined();
    expect(f0.glyph).toBe('fingering1');
    expect(f2.glyph).toBe('fingering5');
    expect(f0.x + 0.9).toBeLessThan(lowest.x);
    expect(f2.x + 0.9).toBeLessThan(highest.x);
    expect(Math.abs(f0.y - (lowest.y + 0.5))).toBeLessThan(0.01);
    expect(Math.abs(f2.y - (highest.y + 0.5))).toBeLessThan(0.01);
  });

  it('CL10: the digits of a chord with an accidental stand left of the accidental', () => {
    const score = createEmptyScore({ numMeasures: 1 });
    const chord = createNote({ pitches: [createPitch('F', 4, 1), createPitch('A', 4, 0)], baseType: 'half' });
    score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = [chord, createNote({ pitches: [createPitch('C', 5, 0)], baseType: 'half' })];
    const s = setFingering(chord.id, 0, 2).apply(score);
    const items = itemsOf(s);
    const acc = items.find((it) => it.id.startsWith(`${chord.id}-acc-`))!;
    const f = find(items, `${chord.id}-finger-0`)!;
    expect(f.x + 0.9).toBeLessThanOrEqual(acc.x);
  });

  it('CL11: a finger and a chord symbol together stack: finger closest, chord symbol above it', () => {
    const { score, notes } = build();
    const s = setChordSymbol(notes[0].id, 'C').apply(setFingering(notes[0].id, 0, 1).apply(score));
    const items = itemsOf(s);
    const f = find(items, `${notes[0].id}-finger-0`)!;
    const c = find(items, `${notes[0].id}-chord`)!;
    expect(c.y).toBeLessThan(f.y - 1);
  });

  it('CL12: a chord symbol in the lower staff of a grand staff pushes the staves apart', () => {
    const { score, notes } = build(true);
    const staffGap = (sc: Score): number => {
      const sys = layoutScore(sc, { width: 300 }).systems[0];
      return sys.staves[1].y - sys.staves[0].y;
    };
    const base = staffGap(score);
    const marked = setChordSymbol(notes[0].id, 'C').apply(score);
    expect(staffGap(marked)).toBeGreaterThan(base);
  });

  it('CL14: the chord symbols of a staff stand on one line, and the marks stacked above one move up with it', () => {
    const score = createEmptyScore({ numMeasures: 1 });
    const high = createNote({ pitches: [createPitch('A', 6, 0)], baseType: 'quarter' });
    const lows = [0, 1, 2].map(() => createNote({ pitches: [createPitch('C', 5, 0)], baseType: 'quarter' }));
    score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = [lows[0], high, lows[1], lows[2]];
    let s = setChordSymbol(lows[0].id, 'C').apply(score);
    s = setChordSymbol(high.id, 'Am').apply(s);
    s = setChordSymbol(lows[1].id, 'G7').apply(s);
    s = setTextMarks(lows[0].id, [mark('dolce')]).apply(s);
    const items = itemsOf(s);
    const rows = [lows[0].id, high.id, lows[1].id].map((id) => find(items, `${id}-chord`)!.y);
    expect(rows[0]).toBe(rows[1]);
    expect(rows[1]).toBe(rows[2]);
    const text = find(items, `${lows[0].id}-text-0`)!;
    expect(text.y).toBeLessThan(rows[0] - 1.3);
  });

  it('CL15: a chord with finger numbers gets room left of its noteheads, also at the start of a measure', () => {
    const make = (withFinger: boolean): { x: number; fingerX?: number } => {
      const score = createEmptyScore({ numMeasures: 1 });
      const chord = createNote({ pitches: [createPitch('E', 4, 0), createPitch('G', 4, 0)], baseType: 'half' });
      score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = [chord, createNote({ pitches: [createPitch('C', 5, 0)], baseType: 'half' })];
      const s = withFinger ? setFingering(chord.id, 0, 1).apply(score) : score;
      const items = itemsOf(s);
      return { x: headOf(items, chord.id).x, fingerX: find(items, `${chord.id}-finger-0`)?.x };
    };
    const plain = make(false);
    const fingered = make(true);
    expect(fingered.x - plain.x).toBeGreaterThanOrEqual(1.0);
    expect((fingered.fingerX as number) + 0.9).toBeLessThan(fingered.x);
    // the digit stays right of where the head used to be minus its own room, i.e. clear of the bar line side
    expect((fingered.fingerX as number)).toBeGreaterThan(plain.x - 1.0);
  });

  it('CL13: the layout items of a score are the same on a second run (cache safe), also after a symbol is removed', () => {
    const { score, notes } = build();
    const s = setChordSymbol(notes[0].id, 'Am').apply(setFingering(notes[1].id, 0, 2).apply(score));
    const first = itemsOf(s).map((it) => `${it.id}:${it.x}:${it.y}`);
    const second = itemsOf(s).map((it) => `${it.id}:${it.x}:${it.y}`);
    expect(second).toEqual(first);
    const removed = setChordSymbol(notes[0].id, '').apply(s);
    expect(find(itemsOf(removed), `${notes[0].id}-chord`)).toBeUndefined();
    expect(find(itemsOf(s), `${notes[0].id}-chord`)).toBeDefined();
  });
});
