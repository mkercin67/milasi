// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Piano pedal in playback (M14-4). A pedal goes down at the start of its first event and comes up at the end of its
 * last event; a note that sounds while the pedal is down rings on until it comes up. Where one pedal ends on the event
 * that starts the next one (a change), the first comes up at the start of that event, so nothing carries over it.
 *
 * The notes of the schedule keep their written lengths (the MIDI file writes the pedal as controller 64 instead);
 * `notesWithPedal` gives the longer notes the players and the audio export use.
 */
import type { Score } from '../core/model';
import type { ScheduledNote, ScheduledPedal } from './types';

type Ranges = Map<string, Array<{ startSeconds: number; endSeconds: number }>>;

const EPS = 1e-6;

/**
 * The pedals of the score as seconds, one per pass of the music (a repeated pedal is there once per pass).
 * `eventRanges` are the played times of every event, as the schedule builds them.
 */
export function buildPedals(score: Score, eventRanges: Ranges): ScheduledPedal[] {
  const out: ScheduledPedal[] = [];
  for (const part of score.parts) {
    for (const staff of part.staves) {
      const pedals = staff.pedals ?? [];
      for (const p of pedals) {
        const starts = eventRanges.get(p.startEventId);
        const ends = eventRanges.get(p.endEventId);
        if (!starts || !ends) continue;
        // A pedal whose last event starts another pedal comes up where the next one goes down.
        const change = p.endEventId !== p.startEventId && pedals.some((q) => q.startEventId === p.endEventId);
        for (let k = 0; k < Math.min(starts.length, ends.length); k++) {
          const down = starts[k].startSeconds;
          const up = change ? ends[k].startSeconds : ends[k].endSeconds;
          if (up > down + EPS) out.push({ partId: part.id, downSeconds: down, upSeconds: up });
        }
      }
    }
  }
  return out.sort((a, b) => a.downSeconds - b.downSeconds || a.upSeconds - b.upSeconds);
}

/** Moves the pedals for a schedule that starts later (the notes before `offset` are gone). */
export function shiftPedals(pedals: ScheduledPedal[], offset: number): ScheduledPedal[] {
  return pedals
    .filter((p) => p.upSeconds > offset + EPS)
    .map((p) => ({ ...p, downSeconds: Math.max(0, p.downSeconds - offset), upSeconds: p.upSeconds - offset }));
}

/** How long a note sounds with the pedals of its part: until the pedal comes up, if that is later than its own end. */
export function heldSeconds(note: Pick<ScheduledNote, 'partId' | 'startSeconds' | 'durationSeconds'>, pedals: readonly ScheduledPedal[]): number {
  const end = note.startSeconds + note.durationSeconds;
  let held = end;
  for (const p of pedals) {
    if (p.partId !== note.partId) continue;
    if (p.downSeconds > end) break;
    const pressedWhileSounding = note.startSeconds < p.downSeconds - EPS && end > p.downSeconds + EPS;
    const startedUnderPedal = note.startSeconds >= p.downSeconds - EPS && note.startSeconds < p.upSeconds - EPS;
    if ((pressedWhileSounding || startedUnderPedal) && p.upSeconds > held) held = p.upSeconds;
  }
  return held - note.startSeconds;
}

/** The notes of a schedule with the lengths the pedals give them (the same array when there is no pedal). */
export function notesWithPedal(schedule: { notes: ScheduledNote[]; pedals?: ScheduledPedal[] }): ScheduledNote[] {
  const pedals = schedule.pedals;
  if (!pedals || pedals.length === 0) return schedule.notes;
  return schedule.notes.map((n) => {
    const d = heldSeconds(n, pedals);
    return d > n.durationSeconds + EPS ? { ...n, durationSeconds: d } : n;
  });
}
