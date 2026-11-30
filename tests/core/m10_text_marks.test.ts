// SPDX-License-Identifier: GPL-3.0-or-later
// M10-1: text marks, rehearsal marks and bowing in the core: rules, commands, validation and paste.
import { describe, expect, it } from 'vitest';
import { setRehearsal } from '../../src/core/commands';
import { createEmptyScore, createNote, createPitch, createRest } from '../../src/core/factory';
import { pasteEvents } from '../../src/core/clipboard';
import type { NoteEvent, Score, ScoreEvent, TextMark } from '../../src/core/model';
import { setTextMarks, toggleBowing } from '../../src/core/notationCommands';
import { normalizeRehearsal, normalizeTextMarks } from '../../src/core/textMarks';
import { validateScore } from '../../src/core/validate';

/** One measure of four quarter notes (C D E F) and a score with one measure of a rest: ids of the notes are returned. */
function build(): { score: Score; notes: NoteEvent[] } {
  const score = createEmptyScore({ numMeasures: 2 });
  const notes = (['C', 'D', 'E', 'F'] as const).map((s) => createNote({ pitches: [createPitch(s, 5, 0)], baseType: 'quarter' }));
  score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = notes;
  return { score, notes };
}
const eventsOf = (s: Score, m = 0): ScoreEvent[] => s.parts[0].staves[0].measures[s.measures[m].id].voices[0].events;
const mark = (text: string, extra: Partial<TextMark> = {}): TextMark => ({ text, style: 'expression', placement: 'above', ...extra });
const codes = (s: Score): string[] => validateScore(s).map((p) => p.code);

describe('M10-1: text marks, rehearsal marks and bowing', () => {
  it('TM1: text is cleaned to one line, cut at 64 characters, at most four marks, unknown style and placement fall back', () => {
    const long = 'x'.repeat(80);
    const out = normalizeTextMarks([
      { text: '  dolce  ' },
      { text: 'a\nb\r\nc', style: 'technique', placement: 'below' },
      { text: '   ' },
      { text: long, style: 'bogus' as never, placement: 'sideways' as never },
      { text: 'e' },
      { text: 'f' },
      { text: 'g' },
    ]);
    expect(out).toHaveLength(4);
    expect(out![0]).toEqual({ text: 'dolce', style: 'expression', placement: 'above' });
    expect(out![1]).toEqual({ text: 'a b c', style: 'technique', placement: 'below' });
    expect(Array.from(out![2].text)).toHaveLength(64);
    expect(out![2].style).toBe('expression');
    expect(normalizeTextMarks([{ text: ' ' }])).toBeUndefined();
    expect(normalizeTextMarks(undefined)).toBeUndefined();
    expect(normalizeRehearsal('  Giriş · Bağlama \n')).toBe('Giriş · Bağlama');
    expect(normalizeRehearsal('y'.repeat(30))).toHaveLength(24);
    expect(normalizeRehearsal('   ')).toBeUndefined();
  });

  it('TM2: setTextMarks sets, replaces and removes the marks of a note or a rest and leaves the old score alone', () => {
    const { score, notes } = build();
    const rest = createRest({ baseType: 'whole' });
    score.parts[0].staves[0].measures[score.measures[1].id].voices[0].events = [rest];
    const a = setTextMarks(notes[0].id, [mark('dolce')]).apply(score);
    expect((eventsOf(a)[0] as NoteEvent).texts).toEqual([mark('dolce')]);
    expect(eventsOf(score)[0].texts).toBeUndefined();
    const b = setTextMarks(notes[0].id, [mark('pizz.', { style: 'technique', placement: 'below' }), mark('arco', { style: 'technique' })]).apply(a);
    expect(eventsOf(b)[0].texts).toHaveLength(2);
    const c = setTextMarks(notes[0].id, []).apply(b);
    expect(eventsOf(c)[0].texts).toBeUndefined();
    const d = setTextMarks(rest.id, [mark('rit.')]).apply(score);
    expect(eventsOf(d, 1)[0].texts).toEqual([mark('rit.')]);
    expect(codes(d)).toEqual([]);
  });

  it('TM3: toggleBowing sets a down-bow, removes it on the second call, replaces it by an up-bow and skips rests', () => {
    const { score, notes } = build();
    const down = toggleBowing(notes[1].id, 'down').apply(score);
    expect((eventsOf(down)[1] as NoteEvent).bowing).toBe('down');
    expect((eventsOf(toggleBowing(notes[1].id, 'down').apply(down))[1] as NoteEvent).bowing).toBeUndefined();
    expect((eventsOf(toggleBowing(notes[1].id, 'up').apply(down))[1] as NoteEvent).bowing).toBe('up');
    const rest = createRest({ baseType: 'quarter' });
    const withRest = JSON.parse(JSON.stringify(score)) as Score;
    withRest.parts[0].staves[0].measures[withRest.measures[1].id].voices[0].events = [rest];
    expect(toggleBowing(rest.id, 'down').apply(withRest)).toBe(withRest);
    expect(codes(down)).toEqual([]);
  });

  it('TM4: on a range, notes without the sign get it first; when all have it, it is removed from all', () => {
    const { score, notes } = build();
    const range = { kind: 'range' as const, anchorId: notes[0].id, focusId: notes[3].id, staffId: score.parts[0].staves[0].id, voiceIndex: 1 as const };
    const one = toggleBowing(notes[2].id, 'down').apply(score);
    const all = toggleBowing(range, 'down').apply(one);
    expect(eventsOf(all).every((e) => (e as NoteEvent).bowing === 'down')).toBe(true);
    const none = toggleBowing(range, 'down').apply(all);
    expect(eventsOf(none).every((e) => (e as NoteEvent).bowing === undefined)).toBe(true);
  });

  it('TM5: setRehearsal sets, cleans, replaces and removes the mark of a measure, an unknown measure changes nothing', () => {
    const { score } = build();
    const id = score.measures[1].id;
    const a = setRehearsal(id, '  A ').apply(score);
    expect(a.measures[1].rehearsal).toBe('A');
    expect(score.measures[1].rehearsal).toBeUndefined();
    expect(setRehearsal(id, 'Kıta 1').apply(a).measures[1].rehearsal).toBe('Kıta 1');
    expect(setRehearsal(id, '').apply(a).measures[1].rehearsal).toBeUndefined();
    expect(setRehearsal('nope', 'B').apply(score).measures).toEqual(score.measures);
    expect(codes(a)).toEqual([]);
  });

  it('TM6: the validator rejects bad text marks, bad bowing and bad rehearsal marks', () => {
    const { score, notes } = build();
    const bad = (change: (s: Score) => void): string[] => {
      const copy = JSON.parse(JSON.stringify(score)) as Score;
      change(copy);
      return codes(copy);
    };
    const first = (s: Score): ScoreEvent => eventsOf(s)[0];
    void notes;
    expect(bad((s) => (first(s).texts = [mark('')]))).toContain('invalid-text-mark');
    expect(bad((s) => (first(s).texts = [mark('a\nb')]))).toContain('invalid-text-mark');
    expect(bad((s) => (first(s).texts = [mark('x'.repeat(65))]))).toContain('invalid-text-mark');
    expect(bad((s) => (first(s).texts = Array.from({ length: 5 }, () => mark('x'))))).toContain('invalid-text-mark');
    expect(bad((s) => (first(s).texts = [mark('x', { style: 'bold' as never })]))).toContain('invalid-text-mark');
    expect(bad((s) => (first(s).texts = [mark('x', { placement: 'left' as never })]))).toContain('invalid-text-mark');
    expect(bad((s) => (first(s).texts = []))).toContain('invalid-text-mark');
    expect(bad((s) => ((first(s) as NoteEvent).bowing = 'sideways' as never))).toContain('invalid-bowing');
    expect(bad((s) => (s.parts[0].staves[0].measures[s.measures[1].id].voices[0].events = [{ ...createRest({ baseType: 'whole' }), bowing: 'down' } as never]))).toContain('invalid-bowing');
    expect(bad((s) => (s.measures[0].rehearsal = ''))).toContain('invalid-rehearsal');
    expect(bad((s) => (s.measures[0].rehearsal = 'x'.repeat(25)))).toContain('invalid-rehearsal');
    expect(bad((s) => (s.measures[0].rehearsal = ' A'))).toContain('invalid-rehearsal');
    expect(codes(score)).toEqual([]);
  });

  it('TM7: pasted notes and rests keep their text marks and bowing; the rehearsal mark stays at its measure', () => {
    const { score, notes } = build();
    const marked = setTextMarks(notes[0].id, [mark('dolce')]).apply(toggleBowing(notes[0].id, 'up').apply(setRehearsal(score.measures[0].id, 'A').apply(score)));
    const src = eventsOf(marked)[0] as NoteEvent;
    const restSrc = { ...createRest({ baseType: 'quarter' }), texts: [mark('tacet')] };
    const target = { staffId: marked.parts[0].staves[0].id, voiceIndex: 1 as const, startMeasureId: marked.measures[1].id, startOffsetTicks: 0 };
    const pasted = pasteEvents(marked, target, [src, restSrc]);
    const got = eventsOf(pasted, 1);
    expect((got[0] as NoteEvent).bowing).toBe('up');
    expect(got[0].texts).toEqual([mark('dolce')]);
    expect(got[1].texts).toEqual([mark('tacet')]);
    expect(got[0].id).not.toBe(src.id);
    expect(pasted.measures[1].rehearsal).toBeUndefined();
    expect(pasted.measures[0].rehearsal).toBe('A');
    expect(codes(pasted)).toEqual([]);
  });
});
