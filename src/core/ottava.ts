// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Octave lines (M20): 8va, 8vb, 15ma, 15mb.
 *
 * Notes keep their SOUNDING pitch in the model. An octave line only changes how the notes are drawn:
 * under 8va the notes are written one octave lower, under 15ma two octaves lower, under 8vb / 15mb higher.
 * Membership is by time: every note of the staff (all voices) that starts within the tick range of the line is shifted.
 */
import { produce } from 'immer';
import { Command } from './commandTypes';
import { newId } from './factory';
import { Ottava, OttavaType, Pitch, Score } from './model';
import { eventsInRange, Selection, timedStaffEvents } from './selection';
import { measureTicks } from './time';

/** Octaves the SOUNDING pitch lies above the WRITTEN pitch (8va: +1, 15ma: +2, 8vb: -1, 15mb: -2). */
function ottavaOctaves(type: OttavaType): number {
  switch (type) {
    case '8va':
      return 1;
    case '15ma':
      return 2;
    case '8vb':
      return -1;
    case '15mb':
      return -2;
  }
}

/** Label printed at the start of the line. */
export function ottavaLabel(type: OttavaType): string {
  return type;
}

/** Tick span (inclusive start, exclusive end) of every octave line of a staff, with its octave offset. */
interface OttavaSpan {
  ottava: Ottava;
  startTick: number;
  endTick: number;
  octaves: number;
}

export function ottavaSpans(score: Score, staffId: string): OttavaSpan[] {
  let ottavas: Ottava[] | undefined;
  for (const part of score.parts) {
    for (const staff of part.staves) if (staff.id === staffId) ottavas = staff.ottavas;
  }
  if (!ottavas || ottavas.length === 0) return [];
  const timed = timedStaffEvents(score, staffId);
  const byId = new Map(timed.map((t) => [t.event.id, t]));
  const spans: OttavaSpan[] = [];
  for (const o of ottavas) {
    const a = byId.get(o.startEventId);
    const b = byId.get(o.endEventId);
    if (!a || !b) continue;
    spans.push({ ottava: o, startTick: a.startTick, endTick: b.endTick, octaves: ottavaOctaves(o.type) });
  }
  return spans;
}

/** Octaves to subtract from a sounding pitch to get the written pitch, for an event starting at `tick`. */
export function ottavaShiftAt(spans: readonly OttavaSpan[], tick: number): number {
  let shift = 0;
  for (const s of spans) if (tick >= s.startTick && tick < s.endTick) shift += s.octaves;
  return shift;
}

/** Octaves of octave line in force at a place of the staff (measure id and tick inside that measure); 0 when none. */
export function ottavaOctavesAt(score: Score, staffId: string, measureId: string, tickInMeasure: number): number {
  let start = 0;
  for (const m of score.measures) {
    if (m.id === measureId) break;
    start += measureTicks(m.timeSig);
  }
  return ottavaShiftAt(ottavaSpans(score, staffId), start + tickInMeasure);
}

/** Written pitch of a sounding pitch under `octaves` of octave line. */
export function writtenPitch(pitch: Pitch, octaves: number): Pitch {
  return octaves === 0 ? pitch : { ...pitch, octave: pitch.octave - octaves };
}

/** Sounding pitch for a pitch the user clicked at a written position under `octaves` of octave line. */
export function soundingPitch(pitch: Pitch, octaves: number): Pitch {
  return octaves === 0 ? pitch : { ...pitch, octave: pitch.octave + octaves };
}

/**
 * Adds an octave line over the selected range, removes it when the same one exists,
 * or changes its type when another type covers exactly the same range.
 */
export function toggleOttava(selection: Selection, type: OttavaType): Command {
  return {
    name: `Toggle Octave Line ${type}`,
    apply(score: Score): Score {
      if (selection.kind !== 'range') return score;
      const targetEvents = eventsInRange(score, selection);
      if (targetEvents.length < 2) return score;
      const firstId = targetEvents[0].id;
      const lastId = targetEvents[targetEvents.length - 1].id;
      return produce(score, (draft) => {
        for (const part of draft.parts) {
          for (const staff of part.staves) {
            if (staff.id !== selection.staffId) continue;
            if (!staff.ottavas) staff.ottavas = [];
            const existing = staff.ottavas.findIndex((o) => o.startEventId === firstId && o.endEventId === lastId);
            if (existing >= 0) {
              if (staff.ottavas[existing].type === type) staff.ottavas.splice(existing, 1);
              else staff.ottavas[existing].type = type;
            } else {
              staff.ottavas.push({ id: newId(), type, startEventId: firstId, endEventId: lastId });
            }
            if (staff.ottavas.length === 0) delete staff.ottavas;
            return;
          }
        }
      });
    },
  };
}
