// SPDX-License-Identifier: GPL-3.0-or-later
// M9b-4: playback and MIDI export sound a transposing part at its sounding pitch.
import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { addPart } from '../../src/core/ensembleCommands';
import { createEmptyScore, createNote, createPitch } from '../../src/core/factory';
import type { Score } from '../../src/core/model';
import { exportMidi } from '../../src/playback/midiExport';
import { buildSchedule } from '../../src/playback/schedule';

/** Written C5 whole note in: 0 piano, 1 clarinet in B-flat, 2 flute, 3 tenor sax. */
function build(withGrace = false): Score {
  let score = createEmptyScore({ numMeasures: 1 });
  for (const id of ['clarinetBb', 'flute', 'tenorSax']) score = addPart(id as never).apply(score);
  return produce(score, (d) => {
    for (const part of d.parts) {
      const note = createNote({ pitches: [createPitch('C', 5, 0)], baseType: 'whole' });
      if (withGrace) note.graces = [{ kind: 'acciaccatura', pitch: createPitch('D', 5, 0), baseType: '16th' }];
      part.staves[0].measures[d.measures[0].id].voices[0].events = [note];
    }
  });
}
const midisOf = (score: Score, partIndex: number): number[] =>
  buildSchedule(score)
    .notes.filter((n) => n.partId === score.parts[partIndex].id)
    .map((n) => n.midi);

describe('M9b-4: sounding pitch', () => {
  it('SP1: a written C5 sounds as B-flat4 on a B-flat clarinet, C5 on a flute and B-flat3 on a tenor sax', () => {
    const s = build();
    expect(midisOf(s, 1)).toEqual([70]);
    expect(midisOf(s, 2)).toEqual([72]);
    expect(midisOf(s, 3)).toEqual([58]);
    expect(midisOf(s, 0)).toEqual([72]);
  });

  it('SP2: grace notes of a transposing part are shifted too', () => {
    const s = build(true);
    expect(midisOf(s, 1).sort()).toEqual([70, 72]);
    expect(midisOf(s, 2).sort()).toEqual([72, 74]);
  });

  it('SP3: the MIDI file carries the sounding key of the clarinet part', () => {
    const s = build();
    const bytes = Array.from(exportMidi(s));
    const hasNoteOn = (ch: number, key: number): boolean =>
      bytes.some((b, i) => b === (0x90 | ch) && bytes[i + 1] === key);
    expect(hasNoteOn(s.parts[1].midiChannel, 70)).toBe(true);
    expect(hasNoteOn(s.parts[1].midiChannel, 72)).toBe(false);
    expect(hasNoteOn(s.parts[2].midiChannel, 72)).toBe(true);
  });
});
