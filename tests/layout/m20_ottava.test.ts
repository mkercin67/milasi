// SPDX-License-Identifier: GPL-3.0-or-later
// M20: octave lines (8va, 8vb, 15ma, 15mb). The notes keep their sounding pitch; the drawing shows the written pitch,
// a label, a dashed line and a hook. See docs/design/m20-ottava.md.
import { describe, expect, it } from 'vitest';
import { createEmptyScore, createNote, createPitch } from '../../src/core/factory';
import type { Score } from '../../src/core/model';
import { ottavaOctavesAt, ottavaShiftAt, ottavaSpans, soundingPitch, toggleOttava, writtenPitch } from '../../src/core/ottava';
import { validateScore } from '../../src/core/validate';
import { deserializeScore, serializeScore } from '../../src/io/json';
import { layoutScore } from '../../src/layout/layoutScore';

/** One 4/4 measure with four quarter notes C5 D5 E5 F5. */
function fourNotes(): Score {
  const score = structuredClone(createEmptyScore({ measures: 2 }));
  const staff = score.parts[0].staves[0];
  staff.measures[score.measures[0].id].voices[0].events = (['C', 'D', 'E', 'F'] as const).map((step) =>
    createNote({ pitches: [createPitch(step, 5, 0)], baseType: 'quarter' })
  );
  return score;
}
const ids = (score: Score): string[] => score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events.map((e) => e.id);
const staffId = (score: Score): string => score.parts[0].staves[0].id;
function withLine(type: '8va' | '8vb' | '15ma' | '15mb', from = 0, to = 3, base: Score = fourNotes()): Score {
  const score = structuredClone(base);
  const e = ids(score);
  return toggleOttava({ kind: 'range', staffId: staffId(score), voiceIndex: 1, anchorId: e[from], focusId: e[to] }, type).apply(score);
}
const headY = (score: Score, eventId: string): number => {
  const res = layoutScore(score, { width: 900 });
  const it = res.systems.flatMap((s) => s.items).find((i) => i.kind === 'glyph' && i.eventId === eventId && i.glyph?.startsWith('notehead'));
  if (!it) throw new Error('no notehead');
  return it.y;
};
const itemsOf = (score: Score, type: string) => layoutScore(score, { width: 900 }).systems.flatMap((s) => s.items).filter((i) => i.type === type);

describe('M20: octave lines', () => {
  it('OT1: the command adds a line, changes its type on the same range and removes it again', () => {
    const score = fourNotes();
    const e = ids(score);
    const sel = { kind: 'range' as const, staffId: staffId(score), voiceIndex: 1 as const, anchorId: e[0], focusId: e[3] };
    const a = toggleOttava(sel, '8va').apply(score);
    expect(a.parts[0].staves[0].ottavas?.map((o) => o.type)).toEqual(['8va']);
    const b = toggleOttava(sel, '8vb').apply(a);
    expect(b.parts[0].staves[0].ottavas?.map((o) => o.type)).toEqual(['8vb']);
    const c = toggleOttava(sel, '8vb').apply(b);
    expect(c.parts[0].staves[0].ottavas).toBeUndefined();
  });

  it('OT2: octaves in force follow the tick range of the line and its type', () => {
    const score = withLine('15ma', 1, 2);
    const spans = ottavaSpans(score, staffId(score));
    expect(spans).toHaveLength(1);
    expect(ottavaShiftAt(spans, 0)).toBe(0);
    expect(ottavaShiftAt(spans, spans[0].startTick)).toBe(2);
    expect(ottavaShiftAt(spans, spans[0].endTick)).toBe(0);
    expect(ottavaOctavesAt(score, staffId(score), score.measures[0].id, 0)).toBe(0);
    expect(ottavaOctavesAt(score, staffId(score), score.measures[0].id, spans[0].startTick)).toBe(2);
    const down = withLine('8vb');
    expect(ottavaOctavesAt(down, staffId(down), down.measures[0].id, 0)).toBe(-1);
  });

  it('OT3: written and sounding pitch convert both ways', () => {
    const p = createPitch('G', 5, 1);
    expect(writtenPitch(p, 1)).toMatchObject({ step: 'G', octave: 4, alter: 1 });
    expect(soundingPitch(writtenPitch(p, 2), 2)).toEqual(p);
    expect(writtenPitch(p, 0)).toBe(p);
  });

  it('OT4: under 8va the notes are drawn an octave lower, the model keeps the sounding pitch', () => {
    const plain = fourNotes();
    const marked = withLine('8va', 0, 3, plain);
    const e = ids(marked);
    // an octave is seven staff positions of half a staff space
    expect(headY(marked, e[0]) - headY(plain, e[0])).toBeCloseTo(3.5, 5);
    expect(headY(marked, e[3]) - headY(plain, e[3])).toBeCloseTo(3.5, 5);
    const ev = marked.parts[0].staves[0].measures[marked.measures[0].id].voices[0].events[0];
    expect(ev.kind === 'note' && ev.pitches[0].octave).toBe(5);
  });

  it('OT5: notes outside the line are drawn where they sound', () => {
    const plain = fourNotes();
    const marked = withLine('8va', 1, 2, plain);
    const e = ids(marked);
    expect(headY(marked, e[0])).toBeCloseTo(headY(plain, e[0]), 5);
    expect(headY(marked, e[3])).toBeCloseTo(headY(plain, e[3]), 5);
    expect(headY(marked, e[1]) - headY(plain, e[1])).toBeCloseTo(3.5, 5);
  });

  it('OT6: the label, the dashed line and the hook are drawn; 8va above the staff, 8vb below it', () => {
    const up = withLine('8va');
    expect(itemsOf(up, 'ottava-label').map((i) => i.text)).toEqual(['8va']);
    const line = itemsOf(up, 'ottava-line').filter((i) => i.dash);
    expect(line).toHaveLength(1);
    expect(line[0].y).toBeLessThan(0);
    expect(itemsOf(up, 'ottava-line').filter((i) => !i.dash)).toHaveLength(1);
    const down = withLine('15mb');
    expect(itemsOf(down, 'ottava-label').map((i) => i.text)).toEqual(['15mb']);
    expect(itemsOf(down, 'ottava-line').find((i) => i.dash)?.y).toBeGreaterThan(4);
  });

  it('OT7: a score without octave lines draws none and the layout does not change the score', () => {
    expect(itemsOf(fourNotes(), 'ottava-line')).toHaveLength(0);
    const marked = withLine('8va');
    const before = JSON.stringify(marked);
    layoutScore(marked, { width: 900 });
    expect(JSON.stringify(marked)).toBe(before);
  });

  it('OT8: the line survives JSON and validates; a line with a missing end event is an error', () => {
    const marked = withLine('15ma');
    const back = deserializeScore(serializeScore(marked));
    expect(back.parts[0].staves[0].ottavas?.[0].type).toBe('15ma');
    expect(validateScore(back).filter((p) => p.severity === 'error')).toEqual([]);
    const broken = structuredClone(marked);
    broken.parts[0].staves[0].ottavas![0].endEventId = 'gone';
    expect(validateScore(broken).some((p) => p.code === 'ottava-missing-event')).toBe(true);
  });
});
