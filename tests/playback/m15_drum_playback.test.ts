// SPDX-License-Identifier: GPL-3.0-or-later
// M15-9b: a single-sound percussion part plays its drum key on the percussion channel, in the schedule and in the MIDI file.
import { describe, expect, it } from 'vitest';
import { createEmptyScore, createNote, createPitch } from '../../src/core/factory';
import type { NoteEvent, Score } from '../../src/core/model';
import { exportMidi } from '../../src/playback/midiExport';
import { buildSchedule } from '../../src/playback/schedule';

function drumScore(drumKey?: number): Score {
  const score = createEmptyScore({ numMeasures: 1 } as never);
  const trill: NoteEvent = createNote({ pitches: [createPitch('G', 5, 1)], baseType: 'half' });
  trill.ornament = 'trill';
  score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = [createNote({ pitches: [createPitch('E', 4, 0)], baseType: 'half' }), trill];
  score.parts[0].midiChannel = 2;
  if (drumKey !== undefined) score.parts[0].drumKey = drumKey;
  return score;
}

function find(bytes: Uint8Array, pattern: number[]): number[] {
  const found: number[] = [];
  for (let i = 0; i + pattern.length <= bytes.length; i++) if (pattern.every((b, j) => bytes[i + j] === b)) found.push(i);
  return found;
}

describe('M15-9b drum parts in playback', () => {
  it('DP1: every note of a drum part is its key on channel 9, whatever its pitch, with no detune', () => {
    const notes = buildSchedule(drumScore(54)).notes;
    expect(notes.map((n) => [n.midi, n.detuneCents ?? 0, n.midiChannel])).toEqual([[54, 0, 9], [54, 0, 9]]);
  });

  it('DP2: an ornament on a drum note is not played as a trill: one note for the half note', () => {
    expect(buildSchedule(drumScore(54)).notes).toHaveLength(2);
    expect(buildSchedule(drumScore()).notes.length).toBeGreaterThan(2);
  });

  it('DP3: the MIDI file has the drum key on channel 9 (0x99) and nothing of the part on its own channel', () => {
    const bytes = exportMidi(drumScore(54));
    expect(find(bytes, [0x99, 54])).toHaveLength(2);
    expect(find(bytes, [0x92, 64])).toHaveLength(0);
    expect(find(bytes, [0x92, 79])).toHaveLength(0);
  });

  it('DP4: a normal part is untouched: its own channel, its own pitches', () => {
    const notes = buildSchedule(drumScore()).notes;
    expect(notes[0]).toMatchObject({ midi: 64, midiChannel: 2 });
    expect(find(exportMidi(drumScore()), [0x92, 64])).toHaveLength(1);
  });
});
