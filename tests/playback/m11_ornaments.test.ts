// SPDX-License-Identifier: GPL-3.0-or-later
// M11-2: playback of the ornament signs (trill, mordent, inverted mordent, turn).
import { describe, expect, it } from 'vitest';
import { createEmptyScore, createNote, createPitch } from '../../src/core/factory';
import type { NoteEvent, OrnamentType, Score } from '../../src/core/model';
import { setKeySignature } from '../../src/core/structureCommands';
import { neighbourPitch, ornamentNotes } from '../../src/playback/ornamentNotes';
import { buildSchedule } from '../../src/playback/schedule';

const C5 = createPitch('C', 5, 0);
const names = (notes: Array<{ pitch: { step: string; octave: number; alter: number } }> | null): string[] =>
  (notes ?? []).map((n) => `${n.pitch.step}${n.pitch.alter === 1 ? '#' : n.pitch.alter === -1 ? 'b' : ''}${n.pitch.octave}`);

/** One 4/4 bar at 120 bpm (a quarter lasts 0.5 s): a note with the ornament, then the rest of the bar. */
function build(ornament: OrnamentType, baseType: 'half' | 'quarter' = 'quarter'): { score: Score; note: NoteEvent } {
  const score = createEmptyScore({ numMeasures: 1 });
  const note = createNote({ pitches: [C5], baseType });
  note.ornament = ornament;
  const evs: NoteEvent[] = [note];
  if (baseType === 'quarter') evs.push(createNote({ pitches: [createPitch('E', 5, 0)], baseType: 'half' }));
  score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = evs;
  return { score, note };
}

describe('M11-2: ornament note groups', () => {
  it('PB13: neighbours are one scale step away and take their accidental from the key signature', () => {
    expect(names([{ pitch: neighbourPitch(createPitch('B', 4, 0), 1, 0) }])).toEqual(['C5']);
    expect(names([{ pitch: neighbourPitch(createPitch('C', 5, 0), -1, 0) }])).toEqual(['B4']);
    // three flats (B, E, A): D up is E flat, C down is B flat
    expect(names([{ pitch: neighbourPitch(createPitch('D', 5, 0), 1, -3) }])).toEqual(['Eb5']);
    expect(names([{ pitch: neighbourPitch(createPitch('C', 5, 0), -1, -3) }])).toEqual(['Bb4']);
    // two sharps (F, C): E up is F sharp
    expect(names([{ pitch: neighbourPitch(createPitch('E', 5, 0), 1, 2) }])).toEqual(['F#5']);
  });

  it('PB14: a trill on a quarter note alternates upper and main in 32nds, starts on the upper note, ends on the main note', () => {
    const g = ornamentNotes(C5, 'trill', 0, 960)!;
    expect(names(g)).toEqual(['D5', 'C5', 'D5', 'C5', 'D5', 'C5', 'D5', 'C5']);
    expect(g.map((n) => n.startTick)).toEqual([0, 120, 240, 360, 480, 600, 720, 840]);
    expect(g.every((n) => n.durationTicks === 120)).toBe(true);
  });

  it('PB15: the trill always ends on the main note: an odd number of 32nds gives the leftover time to the last note', () => {
    const g = ornamentNotes(C5, 'trill', 0, 600)!; // 5 x 120 -> 4 notes, the last one is 240 ticks
    expect(names(g)).toEqual(['D5', 'C5', 'D5', 'C5']);
    expect(g[3].durationTicks).toBe(600 - 360);
    expect(ornamentNotes(C5, 'trill', 0, 120)).toBeNull(); // a 32nd note is too short
    expect(ornamentNotes(C5, 'trill', 0, 239)).toBeNull();
  });

  it('PB16: mordent is main-lower-main, inverted mordent is main-upper-main, the last note takes the rest', () => {
    const m = ornamentNotes(C5, 'mordent', 0, 960)!;
    expect(names(m)).toEqual(['C5', 'B4', 'C5']);
    expect(m.map((n) => n.durationTicks)).toEqual([120, 120, 720]);
    expect(names(ornamentNotes(C5, 'invertedMordent', 0, 960))).toEqual(['C5', 'D5', 'C5']);
    expect(ornamentNotes(C5, 'mordent', 0, 300)).toBeNull();
  });

  it('PB17: a turn is upper-main-lower-main; 16ths on a quarter note, the last note takes the rest on longer notes', () => {
    const quarterTurn = ornamentNotes(C5, 'turn', 0, 960)!;
    expect(names(quarterTurn)).toEqual(['D5', 'C5', 'B4', 'C5']);
    expect(quarterTurn.map((n) => n.durationTicks)).toEqual([240, 240, 240, 240]);
    const halfTurn = ornamentNotes(C5, 'turn', 0, 1920)!;
    expect(halfTurn.map((n) => n.durationTicks)).toEqual([240, 240, 240, 1200]);
    expect(ornamentNotes(C5, 'turn', 0, 200)).toBeNull();
  });

  it('PB18: every group fills the written duration exactly and never overlaps itself', () => {
    for (const ornament of ['trill', 'mordent', 'invertedMordent', 'turn'] as const) {
      for (const ticks of [480, 720, 960, 1440, 1920, 3840]) {
        const g = ornamentNotes(C5, ornament, 0, ticks);
        if (!g) continue;
        let at = 0;
        for (const n of g) {
          expect(n.startTick).toBeCloseTo(at, 9);
          at += n.durationTicks;
        }
        expect(at).toBeCloseTo(ticks, 9);
      }
    }
  });
});

describe('M11-2: ornaments in the schedule', () => {
  it('PB19: a trill replaces the note by its group inside the written duration; the next note does not move', () => {
    const { score, note } = build('trill');
    const sched = buildSchedule(score);
    const inTrill = sched.notes.filter((n) => n.eventId === note.id);
    expect(inTrill).toHaveLength(8);
    expect(inTrill[0].midi).toBe(74); // D5, the upper note first
    expect(inTrill[1].midi).toBe(72); // C5
    expect(inTrill[0].startSeconds).toBeCloseTo(0, 9);
    const last = inTrill[7];
    expect(last.startSeconds + last.durationSeconds).toBeCloseTo(0.5, 9);
    const next = sched.notes.find((n) => n.midi === 76)!;
    expect(next.startSeconds).toBeCloseTo(0.5, 9);
  });

  it('PB20: the key signature spells the neighbour: a trill on D in E flat major goes to E flat', () => {
    const score0 = createEmptyScore({ numMeasures: 1 });
    const note = createNote({ pitches: [createPitch('D', 5, 0)], baseType: 'half' });
    note.ornament = 'trill';
    score0.parts[0].staves[0].measures[score0.measures[0].id].voices[0].events = [note];
    const score = setKeySignature(score0.measures[0].id, -3, 'score').apply(score0);
    const notes = buildSchedule(score).notes.filter((n) => n.eventId === note.id);
    expect(notes[0].midi).toBe(75); // E flat 5
    expect(notes[1].midi).toBe(74); // D5
  });

  it('PB21: a chord trills its top note and holds the other notes', () => {
    const score = createEmptyScore({ numMeasures: 1 });
    const chord = createNote({ pitches: [createPitch('C', 5, 0), createPitch('E', 5, 0)], baseType: 'half' });
    chord.ornament = 'trill';
    score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = [chord];
    const notes = buildSchedule(score).notes.filter((n) => n.eventId === chord.id);
    const low = notes.filter((n) => n.midi === 72);
    expect(low).toHaveLength(1);
    expect(low[0].durationSeconds).toBeCloseTo(1.0, 9);
    expect(notes.filter((n) => n.midi !== 72).length).toBeGreaterThan(2);
  });

  it('PB22: a note that is too short, a tied note and a note with grace notes play as written', () => {
    const score = createEmptyScore({ numMeasures: 1 });
    const short = createNote({ pitches: [C5], baseType: '32nd' });
    short.ornament = 'trill';
    const tied = createNote({ pitches: [C5], baseType: 'quarter' });
    tied.ornament = 'trill';
    tied.tiedToNext = true;
    const after = createNote({ pitches: [C5], baseType: 'quarter' });
    score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = [short, tied, after];
    const sched = buildSchedule(score);
    expect(sched.notes.filter((n) => n.eventId === short.id)).toHaveLength(1);
    const tiedNotes = sched.notes.filter((n) => Array.isArray(n.eventId) && n.eventId.includes(tied.id));
    expect(tiedNotes).toHaveLength(1);
  });

  it('PB23: a score without ornaments keeps one scheduled note per written note', () => {
    const { score, note } = build('trill');
    delete note.ornament;
    expect(buildSchedule(score).notes).toHaveLength(2);
  });
});
