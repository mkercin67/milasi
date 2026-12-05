// SPDX-License-Identifier: GPL-3.0-or-later
// M14-4: the piano pedal in playback, WAV export and MIDI export.
import { describe, expect, it } from 'vitest';
import { createEmptyScore, createNote, createPitch, createRest } from '../../src/core/factory';
import type { NoteEvent, Score } from '../../src/core/model';
import { addPedal } from '../../src/core/notationCommands';
import { audioTriggers } from '../../src/playback/exportAudio';
import { FakeEngine } from '../../src/playback/fakeEngine';
import { exportMidi } from '../../src/playback/midiExport';
import { heldSeconds, notesWithPedal } from '../../src/playback/pedal';
import { Player } from '../../src/playback/player';
import { buildSchedule } from '../../src/playback/schedule';
import { buildClarinetPianoPhrase } from '../fixtures/clarinetPianoOriginal';

const staffId = (s: Score): string => s.parts[0].staves[0].id;

/** Two measures at 120 quarters a minute: C E G C (quarters, 0.5 s each), then four quarter rests. */
function build(): { score: Score; notes: NoteEvent[] } {
  const score = createEmptyScore({ numMeasures: 2 });
  const notes = (['C', 'E', 'G', 'C'] as const).map((s, i) => createNote({ pitches: [createPitch(s, i === 3 ? 5 : 4, 0)], baseType: 'quarter' }));
  score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = notes;
  score.parts[0].staves[0].measures[score.measures[1].id].voices[0].events = [0, 1, 2, 3].map(() => createRest({ baseType: 'quarter' }));
  return { score, notes };
}
const durations = (s: Score): number[] => notesWithPedal(buildSchedule(s)).map((n) => Number(n.durationSeconds.toFixed(3)));

describe('M14-4: pedal in playback', () => {
  it('PP1: a pedal is down from the start of its first event to the end of its last, in seconds', () => {
    const { score, notes } = build();
    const sched = buildSchedule(addPedal(staffId(score), notes[0].id, notes[2].id).apply(score));
    expect(sched.pedals).toHaveLength(1);
    expect(sched.pedals![0].downSeconds).toBeCloseTo(0, 3);
    expect(sched.pedals![0].upSeconds).toBeCloseTo(1.5, 3);
    expect(sched.pedals![0].partId).toBe(score.parts[0].id);
  });

  it('PP2: the notes under the pedal ring on until it comes up, the others keep their length, the schedule itself is not changed', () => {
    const { score, notes } = build();
    const marked = addPedal(staffId(score), notes[0].id, notes[2].id).apply(score);
    expect(durations(marked)).toEqual([1.5, 1.0, 0.5, 0.5]);
    expect(buildSchedule(marked).notes.map((n) => Number(n.durationSeconds.toFixed(3)))).toEqual([0.5, 0.5, 0.5, 0.5]);
  });

  it('PP3: at a change the first pedal comes up where the second goes down, and nothing carries over', () => {
    const { score, notes } = build();
    let marked = addPedal(staffId(score), notes[0].id, notes[2].id).apply(score);
    marked = addPedal(staffId(score), notes[2].id, notes[3].id).apply(marked);
    const sched = buildSchedule(marked);
    expect(sched.pedals!.map((p) => [Number(p.downSeconds.toFixed(3)), Number(p.upSeconds.toFixed(3))])).toEqual([[0, 1], [1, 2]]);
    expect(durations(marked)).toEqual([1.0, 0.5, 1.0, 0.5]);
  });

  it('PP4: a pedal acts on the notes of its own part only, on both staves of a piano', () => {
    const score = buildClarinetPianoPhrase();
    const lower = score.parts[1].staves[1];
    const events = score.measures.flatMap((m) => lower.measures[m.id].voices[0].events);
    const marked = addPedal(lower.id, events[0].id, events[events.length - 1].id).apply(score);
    const plain = buildSchedule(score).notes;
    const held = notesWithPedal(buildSchedule(marked));
    expect(held).toHaveLength(plain.length);
    held.forEach((n, i) => {
      if (n.partId === score.parts[0].id) expect(n.durationSeconds).toBe(plain[i].durationSeconds);
    });
    expect(held.some((n, i) => n.partId === score.parts[1].id && n.durationSeconds > plain[i].durationSeconds + 1e-6)).toBe(true);
  });

  it('PP5: a note that is sounding when the pedal goes down is held too, and a note that ended before it is not', () => {
    const pedal = [{ partId: 'p', downSeconds: 1, upSeconds: 3 }];
    expect(heldSeconds({ partId: 'p', startSeconds: 0.5, durationSeconds: 1, }, pedal)).toBeCloseTo(2.5, 6);
    expect(heldSeconds({ partId: 'p', startSeconds: 0, durationSeconds: 0.5 }, pedal)).toBeCloseTo(0.5, 6);
    expect(heldSeconds({ partId: 'p', startSeconds: 3, durationSeconds: 0.5 }, pedal)).toBeCloseTo(0.5, 6);
    expect(heldSeconds({ partId: 'q', startSeconds: 1, durationSeconds: 0.5 }, pedal)).toBeCloseTo(0.5, 6);
    expect(heldSeconds({ partId: 'p', startSeconds: 1, durationSeconds: 5 }, pedal)).toBeCloseTo(5, 6);
  });

  it('PP6: starting from an event moves the pedal with it', () => {
    const { score, notes } = build();
    const marked = addPedal(staffId(score), notes[0].id, notes[2].id).apply(score);
    const from = buildSchedule(marked, { fromEventId: notes[2].id });
    expect(from.pedals).toHaveLength(1);
    expect(from.pedals![0].downSeconds).toBeCloseTo(0, 3);
    expect(from.pedals![0].upSeconds).toBeCloseTo(0.5, 3);
    expect(buildSchedule(marked, { fromEventId: notes[3].id }).pedals).toBeUndefined();
  });

  it('PP7: a score without a pedal has no pedal in its schedule, and its notes are the very same array', () => {
    const { score } = build();
    const sched = buildSchedule(score);
    expect(sched.pedals).toBeUndefined();
    expect(notesWithPedal(sched)).toBe(sched.notes);
  });

  it('PP8: the audio export uses the held lengths', () => {
    const { score, notes } = build();
    const marked = addPedal(staffId(score), notes[0].id, notes[2].id).apply(score);
    const lengths = audioTriggers(marked).triggers.map((t) => Number(t.note.durationSeconds.toFixed(3)));
    expect(lengths).toEqual([1.5, 1.0, 0.5, 0.5]);
  });

  it('PP9: the MIDI file has sustain pedal down (controller 64, 127) and up (0) on the channel of the part, and note lengths as written', () => {
    const { score, notes } = build();
    const marked = addPedal(staffId(score), notes[0].id, notes[2].id).apply(score);
    const bytes = Array.from(exportMidi(marked));
    const ch = marked.parts[0].midiChannel & 15;
    const count = (a: number, b: number, c: number): number => {
      let n = 0;
      for (let i = 0; i + 2 < bytes.length; i++) if (bytes[i] === a && bytes[i + 1] === b && bytes[i + 2] === c) n++;
      return n;
    };
    expect(count(0xb0 | ch, 64, 127)).toBe(1);
    expect(count(0xb0 | ch, 64, 0)).toBe(1);
    const plain = Array.from(exportMidi(score));
    let pedalBytes = 0;
    for (let i = 0; i + 2 < plain.length; i++) if (plain[i] === (0xb0 | ch) && plain[i + 1] === 64) pedalBytes++;
    expect(pedalBytes).toBe(0);
    expect(bytes.length).toBe(plain.length + 8);
  });

  it('PP10: the live player and the audio export give the notes the same lengths', async () => {
    const { score, notes } = build();
    const marked = addPedal(staffId(score), notes[0].id, notes[2].id).apply(score);
    const engine = new FakeEngine({ manualClock: true });
    const player = new Player(marked, engine);
    await player.play();
    for (let i = 0; i < 40; i++) {
      engine.advanceTime(0.1);
      player.tick();
    }
    player.stop();
    const live = [...engine.logs].sort((a, b) => a.atSeconds - b.atSeconds).map((l) => Number(l.note.durationSeconds.toFixed(3)));
    const exported = audioTriggers(marked).triggers.map((t) => Number(t.note.durationSeconds.toFixed(3)));
    expect(live).toEqual(exported);
    expect(live).toEqual([1.5, 1.0, 0.5, 0.5]);
  });
});
