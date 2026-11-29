// SPDX-License-Identifier: GPL-3.0-or-later
// M9b-3: every note-entry path takes the key signature of the staff (written key), not the concert key.
import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { setKeySignature } from '../../src/core/commands';
import { addPart } from '../../src/core/ensembleCommands';
import { createEmptyScore, createNote, createPitch } from '../../src/core/factory';
import { pitchFromLetter } from '../../src/core/input';
import type { NoteEvent, Score } from '../../src/core/model';
import { resetAccidentalToKeySig } from '../../src/core/notationCommands';
import { staffKeySig } from '../../src/core/transposition';
import { graceKeyResult } from '../../src/ui/editor/graceEntry';

/** Parts: 0 piano (concert), 1 B-flat clarinet, 2 flute (concert), all in concert B-flat major. */
function build(): Score {
  let score = createEmptyScore({ numMeasures: 2 });
  score = addPart('clarinetBb').apply(score);
  score = addPart('flute').apply(score);
  for (const m of score.measures) score = setKeySignature(m.id, -2).apply(score);
  return score;
}
const staffOf = (s: Score, part: number): string => s.parts[part].staves[0].id;

describe('M9b-3: the key signature of a staff', () => {
  it('IK1: staffKeySig is the written key of the staff: none for the B-flat clarinet, two flats for a concert staff', () => {
    const s = build();
    expect(staffKeySig(s, staffOf(s, 1), s.measures[0].id)).toBe(0);
    expect(staffKeySig(s, staffOf(s, 2), s.measures[0].id)).toBe(-2);
    expect(staffKeySig(s, staffOf(s, 0), s.measures[1].id)).toBe(-2);
  });

  it('IK2: an unknown staff or measure falls back to the concert key of the first measure', () => {
    const s = build();
    expect(staffKeySig(s, 'nope', s.measures[0].id)).toBe(-2);
    expect(staffKeySig(s, staffOf(s, 1), 'nope')).toBe(0);
    expect(staffKeySig(s, undefined, undefined)).toBe(-2);
  });

  it('IK3: a typed B is natural on the clarinet staff and flat on a concert staff in B-flat major', () => {
    const s = build();
    const m = s.measures[0].id;
    const at = (part: number) => pitchFromLetter('B', null, { sign: 'G', line: 2 }, staffKeySig(s, staffOf(s, part), m));
    expect(at(1).alter).toBe(0);
    expect(at(2).alter).toBe(-1);
  });

  it('IK4: a key change in the middle is followed: the second measure of the clarinet takes the new written key', () => {
    const base = build();
    const s = setKeySignature(base.measures[1].id, 0).apply(base);
    expect(staffKeySig(s, staffOf(s, 1), s.measures[1].id)).toBe(2);
    expect(staffKeySig(s, staffOf(s, 1), s.measures[0].id)).toBe(0);
  });

  it('IK5: a grace note typed on the clarinet staff uses the written key (F is natural in written C, sharp in written D)', () => {
    const withNote = (concert: number): { score: Score; id: string } => {
      let score = build();
      for (const m of score.measures) score = setKeySignature(m.id, concert).apply(score);
      const note = createNote({ pitches: [createPitch('E', 5, 0)], baseType: 'quarter' });
      score = produce(score, (d) => {
        d.parts[1].staves[0].measures[d.measures[0].id].voices[0].events = [note];
      });
      return { score, id: note.id };
    };
    const press = (concert: number): number => {
      const { score, id } = withNote(concert);
      const r = graceKeyResult(score, id, 'acciaccatura', 'quarter', {
        code: 'KeyF',
        shiftKey: false,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
      });
      if (r.kind !== 'command') throw new Error('expected a command');
      const ev = r.command.apply(score).parts[1].staves[0].measures[score.measures[0].id].voices[0].events[0] as NoteEvent;
      return ev.graces![0].pitch.alter;
    };
    expect(press(-2)).toBe(0); // concert B-flat major = written C major: F natural
    expect(press(0)).toBe(1); // concert C major = written D major: F sharp
  });

  it('IK6: resetting an accidental goes back to the written key of the staff', () => {
    const sharpB = () => createNote({ pitches: [createPitch('B', 4, 1)], baseType: 'whole' });
    const clar = sharpB();
    const flute = sharpB();
    const s = produce(build(), (d) => {
      d.parts[1].staves[0].measures[d.measures[0].id].voices[0].events = [clar];
      d.parts[2].staves[0].measures[d.measures[0].id].voices[0].events = [flute];
    });
    const after = resetAccidentalToKeySig(clar.id).apply(resetAccidentalToKeySig(flute.id).apply(s));
    const alter = (part: number) =>
      (after.parts[part].staves[0].measures[after.measures[0].id].voices[0].events[0] as NoteEvent).pitches[0].alter;
    expect(alter(1)).toBe(0);
    expect(alter(2)).toBe(-1);
  });
});
