// SPDX-License-Identifier: GPL-3.0-or-later
// M14-1: piano pedal and figured bass in the core: parser, text, commands, validation, paste, clean-up.
import { describe, expect, it } from 'vitest';
import { pasteEvents } from '../../src/core/clipboard';
import { deleteEvent } from '../../src/core/commands';
import { createEmptyScore, createNote, createPitch, createRest } from '../../src/core/factory';
import { formatFiguredBass, isValidFiguredBass, parseFiguredBass } from '../../src/core/figuredBass';
import type { FiguredBass, NoteEvent, Score, ScoreEvent } from '../../src/core/model';
import { addPedal, removePedal, setFiguredBass, setPedalStyle } from '../../src/core/notationCommands';
import { validateScore } from '../../src/core/validate';

const eventsOf = (s: Score, m = 0): ScoreEvent[] => s.parts[0].staves[0].measures[s.measures[m].id].voices[0].events;
const codes = (s: Score): string[] => validateScore(s).map((p) => p.code);
const staffId = (s: Score): string => s.parts[0].staves[0].id;

/** Two measures: m. 1 has C E G C (quarters), m. 2 has four quarter rests. */
function build(): { score: Score; notes: NoteEvent[] } {
  const score = createEmptyScore({ numMeasures: 2 });
  const notes = (['C', 'E', 'G', 'C'] as const).map((s, i) => createNote({ pitches: [createPitch(s, i === 3 ? 5 : 4, 0)], baseType: 'quarter' }));
  score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = notes;
  score.parts[0].staves[0].measures[score.measures[1].id].voices[0].events = [0, 1, 2, 3].map(() => createRest({ baseType: 'quarter' }));
  return { score, notes };
}

describe('M14-1: figured bass', () => {
  it('FB1: usual spellings are read as the expected figures', () => {
    const table: Array<[string, FiguredBass]> = [
      ['6', { figures: [{ number: 6 }] }],
      ['6 4', { figures: [{ number: 6 }, { number: 4 }] }],
      ['6/4/3', { figures: [{ number: 6 }, { number: 4 }, { number: 3 }] }],
      ['#', { figures: [{ accidental: 'sharp' }] }],
      ['♭', { figures: [{ accidental: 'flat' }] }],
      ['b6', { figures: [{ number: 6, accidental: 'flat' }] }],
      ['#6 4', { figures: [{ number: 6, accidental: 'sharp' }, { number: 4 }] }],
      ['n', { figures: [{ accidental: 'natural' }] }],
      ['##', { figures: [{ accidental: 'double-sharp' }] }],
      ['bb7', { figures: [{ number: 7, accidental: 'double-flat' }] }],
      ['7+', { figures: [{ number: 7, modifier: 'plus' }] }],
      ['6\\', { figures: [{ number: 6, modifier: 'slash' }] }],
      ['  5   3 ', { figures: [{ number: 5 }, { number: 3 }] }],
      ['15', { figures: [{ number: 15 }] }],
    ];
    for (const [text, expected] of table) {
      const r = parseFiguredBass(text);
      expect(r.figuredBass, text).toEqual(expected);
      expect(r.rejected, text).toEqual([]);
    }
  });

  it('FB2: parts that are not figures, a number outside 1 to 15 and figures past the fourth are rejected, the rest is kept', () => {
    expect(parseFiguredBass('6 x 4').figuredBass).toEqual({ figures: [{ number: 6 }, { number: 4 }] });
    expect(parseFiguredBass('6 x 4').rejected).toEqual(['x']);
    expect(parseFiguredBass('0 16').figuredBass).toBeUndefined();
    expect(parseFiguredBass('0 16').rejected).toEqual(['0', '16']);
    const five = parseFiguredBass('9 8 7 6 5');
    expect(five.figuredBass?.figures).toHaveLength(4);
    expect(five.rejected).toEqual(['5']);
    expect(parseFiguredBass('').figuredBass).toBeUndefined();
    expect(parseFiguredBass('+').figuredBass).toBeUndefined();
  });

  it('FB3: the canonical text is stable (format, parse, format)', () => {
    for (const text of ['6', '6 4', '♯', '♭6', '♮', '♯♯', '♭♭7', '7+', '6\\', '♯6 4 3']) {
      const parsed = parseFiguredBass(text).figuredBass!;
      expect(formatFiguredBass(parsed)).toBe(text);
      expect(formatFiguredBass(parseFiguredBass(formatFiguredBass(parsed)).figuredBass!)).toBe(text);
    }
    expect(formatFiguredBass(parseFiguredBass('#6 b4').figuredBass!)).toBe('♯6 ♭4');
  });

  it('FB4: only one to four figures with a number or an accidental may be stored', () => {
    expect(isValidFiguredBass({ figures: [{ number: 6 }] })).toBe(true);
    expect(isValidFiguredBass({ figures: [{ accidental: 'sharp' }] })).toBe(true);
    expect(isValidFiguredBass({ figures: [] })).toBe(false);
    expect(isValidFiguredBass({ figures: [{}] })).toBe(false);
    expect(isValidFiguredBass({ figures: [{ number: 16 }] })).toBe(false);
    expect(isValidFiguredBass({ figures: [{ number: 2.5 }] })).toBe(false);
    expect(isValidFiguredBass({ figures: [{ number: 6, accidental: 'wavy' }] })).toBe(false);
    expect(isValidFiguredBass({ figures: [{ number: 6, modifier: 'dot' }] })).toBe(false);
    expect(isValidFiguredBass({ figures: [{ number: 1 }, { number: 2 }, { number: 3 }, { number: 4 }, { number: 5 }] })).toBe(false);
    expect(isValidFiguredBass(null)).toBe(false);
    expect(isValidFiguredBass('6')).toBe(false);
  });

  it('FB5: setFiguredBass sets, replaces and removes the figures of a note or a rest, and undo is the old score', () => {
    const { score, notes } = build();
    const set = setFiguredBass(notes[0].id, '6 4').apply(score);
    expect(eventsOf(set)[0].figuredBass).toEqual({ figures: [{ number: 6 }, { number: 4 }] });
    expect(score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events[0].figuredBass).toBeUndefined();
    const replaced = setFiguredBass(notes[0].id, '#').apply(set);
    expect(eventsOf(replaced)[0].figuredBass).toEqual({ figures: [{ accidental: 'sharp' }] });
    expect(eventsOf(setFiguredBass(notes[0].id, '').apply(replaced))[0].figuredBass).toBeUndefined();
    expect(eventsOf(setFiguredBass(notes[0].id, undefined).apply(replaced))[0].figuredBass).toBeUndefined();
    const restId = eventsOf(score, 1)[0].id;
    expect(eventsOf(setFiguredBass(restId, '7').apply(score), 1)[0].figuredBass).toEqual({ figures: [{ number: 7 }] });
    // Text with no figure in it leaves the score as it is.
    expect(setFiguredBass(notes[0].id, 'hello').apply(set)).toBe(set);
    expect(setFiguredBass('missing', '6').apply(score)).toEqual(score);
  });

  it('FB6: invalid figured bass is a validation error, valid figured bass is not', () => {
    const { score, notes } = build();
    expect(codes(setFiguredBass(notes[1].id, '6 4 3').apply(score))).not.toContain('invalid-figured-bass');
    const bad = structuredClone(score);
    (bad.parts[0].staves[0].measures[bad.measures[0].id].voices[0].events[1] as ScoreEvent).figuredBass = { figures: [{ number: 99 }] };
    expect(codes(bad)).toContain('invalid-figured-bass');
  });

  it('FB7: figured bass travels with a pasted note and goes with a deleted one', () => {
    const { score, notes } = build();
    const marked = setFiguredBass(notes[0].id, '6').apply(score);
    const pasted = pasteEvents(marked, { staffId: staffId(marked), voiceIndex: 1, startMeasureId: marked.measures[1].id, startOffsetTicks: 0 }, [eventsOf(marked)[0]]);
    const first = eventsOf(pasted, 1)[0];
    expect(first.kind).toBe('note');
    expect(first.figuredBass).toEqual({ figures: [{ number: 6 }] });
    expect(eventsOf(deleteEvent(notes[0].id).apply(marked)).some((e) => e.figuredBass)).toBe(false);
  });
});

describe('M14-1: piano pedal', () => {
  it('PD1: addPedal puts a pedal between two events of the staff, the style is text unless a line is asked for', () => {
    const { score, notes } = build();
    const a = addPedal(staffId(score), notes[0].id, notes[3].id).apply(score);
    expect(a.parts[0].staves[0].pedals).toHaveLength(1);
    expect(a.parts[0].staves[0].pedals![0]).toMatchObject({ startEventId: notes[0].id, endEventId: notes[3].id });
    expect(a.parts[0].staves[0].pedals![0].style).toBeUndefined();
    const b = addPedal(staffId(score), notes[0].id, notes[3].id, 'line').apply(score);
    expect(b.parts[0].staves[0].pedals![0].style).toBe('line');
    expect(score.parts[0].staves[0].pedals).toBeUndefined();
    expect(codes(a)).not.toContain('invalid-pedal');
    expect(codes(b)).not.toContain('invalid-pedal');
  });

  it('PD2: a pedal may start and end on one event, and may reach into the next measure', () => {
    const { score, notes } = build();
    const rest = eventsOf(score, 1)[1];
    expect(addPedal(staffId(score), notes[2].id, notes[2].id).apply(score).parts[0].staves[0].pedals).toHaveLength(1);
    const across = addPedal(staffId(score), notes[2].id, rest.id).apply(score);
    expect(across.parts[0].staves[0].pedals).toHaveLength(1);
    expect(codes(across)).not.toContain('invalid-pedal');
  });

  it('PD3: an end before the start, a missing event or a missing staff leaves the score as it is', () => {
    const { score, notes } = build();
    expect(addPedal(staffId(score), notes[3].id, notes[0].id).apply(score)).toBe(score);
    expect(addPedal(staffId(score), 'missing', notes[0].id).apply(score)).toBe(score);
    expect(addPedal(staffId(score), notes[0].id, 'missing').apply(score)).toBe(score);
    expect(addPedal('missing', notes[0].id, notes[1].id).apply(score)).toBe(score);
  });

  it('PD4: the same range again only sets the style; two pedals that follow each other are a change', () => {
    const { score, notes } = build();
    const a = addPedal(staffId(score), notes[0].id, notes[1].id).apply(score);
    const b = addPedal(staffId(score), notes[0].id, notes[1].id, 'line').apply(a);
    expect(b.parts[0].staves[0].pedals).toHaveLength(1);
    expect(b.parts[0].staves[0].pedals![0].style).toBe('line');
    const c = addPedal(staffId(score), notes[0].id, notes[1].id, 'text').apply(b);
    expect(c.parts[0].staves[0].pedals![0].style).toBeUndefined();
    const change = addPedal(staffId(score), notes[1].id, notes[3].id).apply(a);
    expect(change.parts[0].staves[0].pedals).toHaveLength(2);
    expect(codes(change)).not.toContain('invalid-pedal');
  });

  it('PD5: removePedal and setPedalStyle work by id and ignore an unknown id', () => {
    const { score, notes } = build();
    const a = addPedal(staffId(score), notes[0].id, notes[3].id).apply(score);
    const id = a.parts[0].staves[0].pedals![0].id;
    expect(setPedalStyle(id, 'line').apply(a).parts[0].staves[0].pedals![0].style).toBe('line');
    expect(setPedalStyle('missing', 'line').apply(a)).toEqual(a);
    expect(removePedal('missing').apply(a)).toEqual(a);
    expect(removePedal(id).apply(a).parts[0].staves[0].pedals).toBeUndefined();
  });

  it('PD6: deleting an event of a pedal removes the pedal', () => {
    const { score, notes } = build();
    const a = addPedal(staffId(score), notes[0].id, notes[3].id).apply(score);
    expect(deleteEvent(notes[3].id).apply(a).parts[0].staves[0].pedals ?? []).toHaveLength(0);
    expect(deleteEvent(notes[1].id).apply(a).parts[0].staves[0].pedals ?? []).toHaveLength(1);
  });

  it('PD7: a pedal with a missing event, a start after the end or an unknown style is a validation error', () => {
    const { score, notes } = build();
    const mk = (p: object): Score => {
      const s = structuredClone(score);
      s.parts[0].staves[0].pedals = [{ id: 'p1', startEventId: notes[0].id, endEventId: notes[1].id, ...p }];
      return s;
    };
    expect(codes(mk({}))).not.toContain('invalid-pedal');
    expect(codes(mk({ endEventId: 'gone' }))).toContain('invalid-pedal');
    expect(codes(mk({ startEventId: notes[3].id, endEventId: notes[0].id }))).toContain('invalid-pedal');
    expect(codes(mk({ style: 'zigzag' }))).toContain('invalid-pedal');
  });

  it('PD8: the pedal is part of the score data and survives a JSON round trip', () => {
    const { score, notes } = build();
    const a = addPedal(staffId(score), notes[0].id, notes[3].id, 'line').apply(score);
    expect(JSON.parse(JSON.stringify(a)).parts[0].staves[0].pedals).toEqual(a.parts[0].staves[0].pedals);
  });
});
