// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Core musical input engine: note and rest replacement, greedy gap filling,
 * measure appending, cursor arithmetic, and octave-nearest pitch calculation.
 */

import { produce } from 'immer';
import {
  BarlineType,
  BaseDurationType,
  Clef,
  Id,
  NoteEvent,
  Pitch,
  PitchStep,
  RestEvent,
  Score,
  ScoreEvent,
} from './model';
import { createMeasure, createNote, createRest, inheritTimeSigDisplay, newId } from './factory';
import { durationTicks, fillMeasureWithRests, measureTicks, PPQ } from './time';
import { plainRestTypes, tupletRanges } from './tupletGroups';
import { getKeySignatureAlter, type KeyAlters } from './pitch';
import { clefMiddleLinePitch } from './clef';
import { Command } from './commands';
import { findStaff, firstStaff } from './staffLookup';

export type RestSpanType = BaseDurationType | 'wholeMeasure';

const STANDARD_DURATIONS: { baseType: BaseDurationType; ticks: number }[] = [
  { baseType: 'whole', ticks: PPQ * 4 },
  { baseType: 'half', ticks: PPQ * 2 },
  { baseType: 'quarter', ticks: PPQ },
  { baseType: 'eighth', ticks: PPQ / 2 },
  { baseType: '16th', ticks: PPQ / 4 },
  { baseType: '32nd', ticks: PPQ / 8 },
];

/**
 * Returns non-dotted rest base types to fill a rhythmic gap greedily.
 *
 * @param offsetTicks - Start offset of the gap from measure start.
 * @param spanTicks - Total duration to fill in integer ticks.
 * @param measureTicks - Total duration of the measure in ticks.
 * @returns Array of rest types ('wholeMeasure', 'half', 'quarter', etc.).
 */
export function restsForSpan(
  offsetTicks: number,
  spanTicks: number,
  measureTicks: number
): RestSpanType[] {
  if (spanTicks <= 0) return [];

  // Special rule: empty measure gets a single wholeMeasure rest
  if (offsetTicks === 0 && spanTicks === measureTicks) {
    return ['wholeMeasure'];
  }

  const result: RestSpanType[] = [];
  let currentOffset = offsetTicks;
  let remaining = spanTicks;

  while (remaining > 0) {
    let chosen: { baseType: BaseDurationType; ticks: number } | null = null;
    for (const d of STANDARD_DURATIONS) {
      if (d.ticks <= remaining && currentOffset % d.ticks === 0) {
        chosen = d;
        break;
      }
    }

    if (!chosen) {
      // Fallback for sub-32nd alignment
      chosen = STANDARD_DURATIONS[STANDARD_DURATIONS.length - 1];
    }

    result.push(chosen.baseType);
    currentOffset += chosen.ticks;
    remaining -= chosen.ticks;
  }

  return result;
}

export interface ScoreCursor {
  staffId: Id;
  voiceIndex: 1 | 2 | 3 | 4;
  measureId: Id;
  tick: number;
}

export interface InputNoteSpec {
  kind: 'note' | 'rest';
  baseType: BaseDurationType;
  dots?: number;
  pitch?: Pitch;
  eventId?: Id;
  /**
   * Tuplet entry (M7c-2b). The first entry creates a COMPLETE group: the entered event plus `actual - 1`
   * rests of the same value, so a measure never holds half a tuplet. Entering on a rest or note of the same
   * tuplet value replaces just that slot.
   */
  tuplet?: { actual: number; normal: number };
}

export type PlanResult =
  | {
      ok: true;
      newEvent: ScoreEvent;
      remainderRests: RestEvent[];
      removedIds: string[];
      /** Rests that keep the part of a split rest BEFORE the cursor (cursor inside a rest, M7b-6). */
      leadingRests: RestEvent[];
      /** Tuplet slots after the entered event (empty unless a new tuplet group is created). */
      groupRests: RestEvent[];
      /** Ticks taken from the cursor: one event, or a whole new tuplet group. */
      spanTicks: number;
      mLength: number;
    }
  | {
      ok: false;
      reason: 'doesNotFit' | 'tuplet';
    };

/**
 * Unequal tuplet groups (M21b). The cursor stands on a REST of a tuplet group and the entered value differs from the slot:
 * the new event takes the place of the rests it covers inside that group and what is left of the last rest is filled with
 * rests of the same ratio, so the group keeps its length. Returns null when the cursor is not on such a slot (the caller
 * then enters a new group as before), or a refusal when the value does not fit inside the group.
 */
function planRefine(
  events: ReadonlyArray<ScoreEvent>,
  tick: number,
  spec: InputNoteSpec,
  tuplet: { actual: number; normal: number },
  mLength: number
): PlanResult | null {
  const dots = spec.dots ?? 0;
  let t = 0;
  let idx = -1;
  const starts: number[] = [];
  events.forEach((ev, i) => {
    starts.push(t);
    if (t === tick) idx = i;
    t += ev.duration;
  });
  if (idx < 0) return null;
  const slot = events[idx];
  if (!slot.tuplet || slot.tuplet.actual !== tuplet.actual || slot.tuplet.normal !== tuplet.normal || slot.kind !== 'rest') return null;
  const range = tupletRanges(events).find((r) => idx >= r.start && idx < r.end);
  if (!range) return null;
  const unit = durationTicks(spec.baseType, dots, tuplet);
  const spanEnd = tick + unit;
  const groupEnd = starts[range.end - 1] + events[range.end - 1].duration;
  if (spanEnd > groupEnd || spanEnd > mLength) return { ok: false, reason: 'tuplet' };
  const removedIds: string[] = [];
  let lastRemovedEnd = spanEnd;
  for (let i = idx; i < range.end; i++) {
    if (starts[i] >= spanEnd) break;
    const ev = events[i];
    if (ev.kind !== 'rest') return { ok: false, reason: 'tuplet' };
    removedIds.push(ev.id);
    lastRemovedEnd = Math.max(lastRemovedEnd, starts[i] + ev.duration);
  }
  const remainder = lastRemovedEnd - spanEnd;
  const written = (remainder * tuplet.actual) / tuplet.normal;
  const types = remainder === 0 ? [] : Number.isInteger(written) ? plainRestTypes(written) : null;
  if (types === null) return { ok: false, reason: 'tuplet' };
  const remainderRests = types.map((rt) => createRest({ baseType: rt, tuplet }));
  const newEvent: ScoreEvent =
    spec.kind === 'note'
      ? createNote({ id: spec.eventId, baseType: spec.baseType, dots, pitches: spec.pitch ? [{ ...spec.pitch }] : [], tuplet, tupletStart: slot.tupletStart === true })
      : createRest({ id: spec.eventId, baseType: spec.baseType, dots, tuplet, tupletStart: slot.tupletStart === true });
  return { ok: true, newEvent, remainderRests, removedIds, leadingRests: [], groupRests: [], spanTicks: unit, mLength };
}

/**
 * Plans the replacement of musical events at a cursor position.
 *
 * Validates measure boundary fit and tuplet restrictions, calculates replaced
 * events, and computes greedy rest filling for any truncated remainder.
 */
export function planEnter(
  score: Score,
  cursor: ScoreCursor,
  spec: InputNoteSpec
): PlanResult {
  const mDef = score.measures.find((m) => m.id === cursor.measureId);
  if (!mDef) {
    return { ok: false, reason: 'doesNotFit' };
  }

  // A pickup (actualTicks) is shorter than the time signature: entry must respect it.
  const mLength = measureLengthTicks(mDef);
  const dots = spec.dots ?? 0;
  const tuplet = spec.tuplet;
  const unitTicks = durationTicks(spec.baseType, dots, tuplet);
  // A ratio whose slot does not fall on the tick grid (7:4, 9:8 ...) is refused: the bar would not add up (M21).
  if (tuplet && (durationTicks(spec.baseType, dots) * tuplet.normal) % tuplet.actual !== 0) {
    return { ok: false, reason: 'tuplet' };
  }

  const part = score.parts.find((p) =>
    p.staves.some((s) => s.id === cursor.staffId)
  );
  const staff = part?.staves.find((s) => s.id === cursor.staffId);
  const sm = staff?.measures[cursor.measureId];
  const voice = sm?.voices.find((v) => v.voiceIndex === cursor.voiceIndex);

  // If voice does not exist yet in this measure, simulate initial rests via addVoice semantics
  const events = voice ? voice.events : fillMeasureWithRests(mLength, () => newId());

  // Tuplet entry on a slot of the same tuplet value replaces only that slot; anywhere else it creates a group.
  let replacesSlot = false;
  let slotWasStart = false;
  if (tuplet) {
    let t0 = 0;
    for (const ev of events) {
      if (
        t0 === cursor.tick &&
        ev.tuplet &&
        ev.tuplet.actual === tuplet.actual &&
        ev.tuplet.normal === tuplet.normal &&
        ev.baseType === spec.baseType &&
        ev.dots === dots
      ) {
        replacesSlot = true;
        slotWasStart = ev.tupletStart === true;
      }
      t0 += ev.duration;
    }
  }
  // A different value on a rest slot of a group of the same ratio refines that group (M21b, unequal groups).
  if (tuplet && !replacesSlot) {
    const refined = planRefine(events, cursor.tick, spec, tuplet, mLength);
    if (refined) return refined;
  }
  const groupSize = tuplet && !replacesSlot ? tuplet.actual : 1;
  const newDuration = unitTicks * groupSize;
  // A new group starts with a marked event (M21b); a replaced slot keeps the mark it had.
  const tupletStart = !!tuplet && (replacesSlot ? slotWasStart : true);

  if (cursor.tick + newDuration > mLength) {
    return { ok: false, reason: 'doesNotFit' };
  }

  // Check for tuplet collision
  let t = 0;
  for (const ev of events) {
    const evStart = t;
    const evEnd = t + ev.duration;
    t = evEnd;

    // Overlaps with [cursor.tick, cursor.tick + newDuration)
    if (evEnd > cursor.tick && evStart < cursor.tick + newDuration) {
      if (ev.tuplet && !(replacesSlot && evStart === cursor.tick)) {
        return { ok: false, reason: 'tuplet' };
      }
    }
  }

  const spanStart = cursor.tick;
  const spanEnd = cursor.tick + newDuration;

  // Identify all events that start inside [spanStart, spanEnd)
  const removedIds: string[] = [];
  let lastRemovedEnd = spanEnd;
  let leadingTypes: ReturnType<typeof restsForSpan> = [];

  t = 0;
  for (const ev of events) {
    const evStart = t;
    const evEnd = t + ev.duration;
    t = evEnd;

    if (evStart >= spanStart && evStart < spanEnd) {
      removedIds.push(ev.id);
      lastRemovedEnd = Math.max(lastRemovedEnd, evEnd);
    } else if (ev.kind === 'rest' && evStart < spanStart && evEnd > spanStart) {
      // The cursor is inside a rest (mouse entry on a grid slot, M7b-6): the rest is split. The part
      // before the cursor stays a rest, the part after the new event becomes the remainder.
      removedIds.push(ev.id);
      lastRemovedEnd = Math.max(lastRemovedEnd, evEnd);
      leadingTypes = restsForSpan(evStart, spanStart - evStart, mLength);
    }
  }
  const leadingRests: RestEvent[] = leadingTypes.map((rt) =>
    rt === 'wholeMeasure'
      ? createRest({ baseType: 'whole', duration: mLength, wholeMeasure: true })
      : createRest({ baseType: rt, duration: durationTicks(rt, 0) })
  );

  // Remainder rests for truncated remainder
  const remainderSpan = lastRemovedEnd - spanEnd;
  const remainderTypes = restsForSpan(spanEnd, remainderSpan, mLength);
  const remainderRests: RestEvent[] = remainderTypes.map((rt) => {
    if (rt === 'wholeMeasure') {
      return createRest({ baseType: 'whole', duration: mLength, wholeMeasure: true });
    }
    return createRest({ baseType: rt, duration: durationTicks(rt, 0) });
  });

  const newEvent: ScoreEvent =
    spec.kind === 'note'
      ? createNote({
          id: spec.eventId,
          baseType: spec.baseType,
          dots,
          pitches: spec.pitch ? [{ ...spec.pitch }] : [],
          tuplet,
          tupletStart,
        })
      : createRest({
          id: spec.eventId,
          baseType: spec.baseType,
          dots,
          tuplet,
          tupletStart,
        });

  const groupRests: RestEvent[] = [];
  for (let i = 1; i < groupSize; i++) {
    groupRests.push(createRest({ baseType: spec.baseType, dots, tuplet }));
  }

  return {
    ok: true,
    newEvent,
    remainderRests,
    removedIds,
    leadingRests,
    groupRests,
    spanTicks: newDuration,
    mLength,
  };
}

/**
 * Creates a command to enter a note or rest at the cursor position in replace mode.
 */
export function enterEventCommand(cursor: ScoreCursor, spec: InputNoteSpec): Command {
  return {
    name: spec.kind === 'note' ? 'enterNote' : 'enterRest',
    apply(score: Score): Score {
      const plan = planEnter(score, cursor, spec);
      if (!plan.ok) {
        return score;
      }

      return produce(score, (draft) => {
        for (const part of draft.parts) {
          const staff = part.staves.find((s) => s.id === cursor.staffId);
          if (!staff) continue;
          let sm = staff.measures[cursor.measureId];
          if (!sm) {
            sm = { voices: [] };
            staff.measures[cursor.measureId] = sm;
          }
          let voice = sm.voices.find((v) => v.voiceIndex === cursor.voiceIndex);
          if (!voice) {
            // Decision D3: First entry into a missing voice creates the voice in that
            // measure in the SAME undo step: rests fill [0, t) via fillMeasureWithRests,
            // then the entered event, then rests to the barline. Voices stay sorted by
            // voiceIndex; gaps are allowed (voices 1 and 3 without 2).
            const mDef = draft.measures.find((m) => m.id === cursor.measureId);
            const mLength = mDef?.actualTicks ?? (mDef ? measureTicks(mDef.timeSig) : 3840);
            const eventDuration = plan.spanTicks;
            const leadingRests = cursor.tick > 0 ? fillMeasureWithRests(cursor.tick, () => newId()) : [];
            const trailingSpan = mLength - (cursor.tick + eventDuration);
            const trailingRests = trailingSpan > 0 ? fillMeasureWithRests(trailingSpan, () => newId()) : [];

            voice = {
              id: newId(),
              voiceIndex: cursor.voiceIndex,
              events: [...leadingRests, plan.newEvent, ...plan.groupRests, ...trailingRests],
            };
            sm.voices.push(voice);
            sm.voices.sort((a, b) => a.voiceIndex - b.voiceIndex);
            return;
          }

          // The new event goes after every kept event that starts before the cursor
          let currentTick = 0;
          let insertionPoint = 0;
          const keptEvents: ScoreEvent[] = [];
          for (const ev of voice.events) {
            if (!plan.removedIds.includes(ev.id)) {
              keptEvents.push(ev);
              if (currentTick < cursor.tick) insertionPoint = keptEvents.length;
            }
            currentTick += ev.duration;
          }

          // Insert leading rests (split rest), the new event, then the remainder rests
          keptEvents.splice(
            insertionPoint,
            0,
            ...plan.leadingRests,
            plan.newEvent,
            ...plan.groupRests,
            ...plan.remainderRests
          );
          voice.events = keptEvents;

          // Clean overrides for removed events
          for (const remId of plan.removedIds) {
            delete draft.overrides[remId];
          }
          return;
        }
      });
    },
  };
}

export function enterNote(
  cursor: ScoreCursor,
  spec: Omit<InputNoteSpec, 'kind'>,
  eventId?: Id
): Command {
  return enterEventCommand(cursor, { ...spec, kind: 'note', eventId: eventId ?? spec.eventId });
}

export function enterRest(
  cursor: ScoreCursor,
  spec: Omit<InputNoteSpec, 'kind' | 'pitch'>,
  eventId?: Id
): Command {
  return enterEventCommand(cursor, { ...spec, kind: 'rest', eventId: eventId ?? spec.eventId });
}

/**
 * Finds the pitch of the last note preceding the cursor in the staff voice.
 */
export function getLastNotePitchBeforeCursor(score: Score, cursor: ScoreCursor | null): Pitch | null {
  if (!cursor) return null;
  const staff = findStaff(score, cursor.staffId);
  if (!staff) return null;

  const mIdx = score.measures.findIndex((m) => m.id === cursor.measureId);
  if (mIdx === -1) return null;

  for (let i = mIdx; i >= 0; i--) {
    const mDef = score.measures[i];
    const sm = staff.measures[mDef.id];
    const voice = sm?.voices.find((v) => v.voiceIndex === cursor.voiceIndex);
    if (!voice) continue;

    let t = 0;
    const notesBefore: Pitch[] = [];
    for (const ev of voice.events) {
      if (i === mIdx && t >= cursor.tick) break;
      if (ev.kind === 'note') {
        const noteEv = ev as NoteEvent;
        if (noteEv.pitches.length > 0) {
          notesBefore.push(noteEv.pitches[0]);
        }
      }
      t += ev.duration;
    }

    if (notesBefore.length > 0) {
      return notesBefore[notesBefore.length - 1];
    }
  }

  return null;
}

/**
 * Creates a command that appends a new measure copying the timeSig and keySig of the last measure.
 */
export function appendMeasure(): Command {
  return {
    name: 'appendMeasure',
    apply(score: Score): Score {
      return produce(score, (draft) => {
        const lastMDef = draft.measures[draft.measures.length - 1];
        const timeSig = lastMDef ? { ...lastMDef.timeSig } : { num: 4, den: 4 };
        const keySig = lastMDef ? lastMDef.keySig : 0; // concert-key-ok: a new measure copies the concert key
        const hadFinal = lastMDef?.endBarline === 'final';
        if (hadFinal && lastMDef) {
          lastMDef.endBarline = 'single';
        }

        const newEndBarline: BarlineType = hadFinal ? 'final' : 'single';
        const newMDef = inheritTimeSigDisplay(
          lastMDef,
          createMeasure(timeSig, keySig, undefined, undefined, newEndBarline)
        );
        draft.measures.push(newMDef);

        const mDuration = measureTicks(timeSig);

        for (const part of draft.parts) {
          for (const staff of part.staves) {
            staff.measures[newMDef.id] = {
              voices: [
                {
                  id: newId(),
                  voiceIndex: 1,
                  events: [
                    createRest({
                      baseType: 'whole',
                      duration: mDuration,
                      wholeMeasure: true,
                    }),
                  ],
                },
              ],
            };
          }
        }
      });
    },
  };
}

/**
 * Advances the score cursor forward by ticks, wrapping across measure boundaries.
 * Preserves cursor.voiceIndex across barlines without falling back to voice 1.
 */
export function advanceCursor(
  score: Score,
  cursor: ScoreCursor,
  ticks: number
): ScoreCursor {
  const mIdx = score.measures.findIndex((m) => m.id === cursor.measureId);
  if (mIdx === -1) return { ...cursor };

  const mDef = score.measures[mIdx];
  const mLength = mDef.actualTicks ?? measureTicks(mDef.timeSig);
  const nextTick = cursor.tick + ticks;

  if (nextTick < mLength) {
    return { ...cursor, tick: nextTick };
  }

  // Measure finished, advance to next measure if available
  if (mIdx + 1 < score.measures.length) {
    const nextMDef = score.measures[mIdx + 1];

    return {
      staffId: cursor.staffId,
      voiceIndex: cursor.voiceIndex,
      measureId: nextMDef.id,
      tick: 0,
    };
  }

  // At the end of the last measure
  return { ...cursor, tick: mLength };
}

/**
 * Moves cursor to the start or end boundary of the current measure in the active voice.
 * - 'start': tick 0 of cursor.measureId
 * - 'end': mLength of cursor.measureId
 * Preserves staffId, measureId, and voiceIndex without mutating the score.
 */
export function moveCursorToMeasureBoundary(
  score: Score,
  cursor: ScoreCursor,
  boundary: 'start' | 'end'
): ScoreCursor {
  const mDef = score.measures.find((m) => m.id === cursor.measureId);
  const mLength = mDef ? measureLengthTicks(mDef) : 3840;
  return {
    staffId: cursor.staffId,
    measureId: cursor.measureId,
    voiceIndex: cursor.voiceIndex,
    tick: boundary === 'start' ? 0 : mLength,
  };
}

/**
 * Length of a measure in ticks. A measure with an explicit actualTicks (pickup or
 * shortened measure) uses that value; otherwise the time signature decides.
 */
function measureLengthTicks(mDef: Score['measures'][number]): number {
  return mDef.actualTicks ?? measureTicks(mDef.timeSig);
}

/**
 * Moves the cursor to the very start or end of the score in the active voice.
 * - 'start': tick 0 of the first measure
 * - 'end': the append position (end of the last measure)
 * Preserves staffId and voiceIndex without mutating the score.
 */
export function moveCursorToScoreBoundary(
  score: Score,
  cursor: ScoreCursor,
  boundary: 'start' | 'end'
): ScoreCursor {
  const target =
    boundary === 'start' ? score.measures[0] : score.measures[score.measures.length - 1];
  if (!target) return { ...cursor };
  return {
    staffId: cursor.staffId,
    voiceIndex: cursor.voiceIndex,
    measureId: target.id,
    tick: boundary === 'start' ? 0 : measureLengthTicks(target),
  };
}

/**
 * Moves the cursor to the start of the previous or next measure in the active voice.
 * - 'prev': if the cursor is inside a measure (tick > 0) it goes to the start of that
 *   measure; at tick 0 it goes to the start of the previous measure (stays at the first).
 * - 'next': goes to the start of the next measure; in the last measure it goes to the
 *   append position (end of that measure).
 * Preserves staffId and voiceIndex without mutating the score.
 */
export function moveCursorToAdjacentMeasure(
  score: Score,
  cursor: ScoreCursor,
  direction: 'prev' | 'next'
): ScoreCursor {
  const idx = score.measures.findIndex((m) => m.id === cursor.measureId);
  if (idx === -1) return { ...cursor };
  const base = { staffId: cursor.staffId, voiceIndex: cursor.voiceIndex };

  if (direction === 'prev') {
    if (cursor.tick > 0) return { ...base, measureId: cursor.measureId, tick: 0 };
    if (idx === 0) return { ...cursor };
    return { ...base, measureId: score.measures[idx - 1].id, tick: 0 };
  }

  if (idx + 1 < score.measures.length) {
    return { ...base, measureId: score.measures[idx + 1].id, tick: 0 };
  }
  return { ...base, measureId: cursor.measureId, tick: measureLengthTicks(score.measures[idx]) };
}

/**
 * Moves cursor to the previous or next event start position across measures.
 * Operates strictly within cursor.voiceIndex without falling back to voice 1.
 * Stops at first event on Left; stops at append position on Right without creating events.
 */
export function moveCursor(
  score: Score,
  cursor: ScoreCursor,
  direction: 'prev' | 'next'
): ScoreCursor {
  const part = score.parts.find((p) => p.staves.some((s) => s.id === cursor.staffId));
  const staff = part?.staves.find((s) => s.id === cursor.staffId);
  if (!staff) return { ...cursor };

  // Flat list of event coordinates across all measures for cursor.voiceIndex
  interface EventLocation {
    measureId: Id;
    tick: number;
    id?: Id;
  }
  const locations: EventLocation[] = [];

  for (const mDef of score.measures) {
    const sm = staff.measures[mDef.id];
    if (!sm) continue;
    const voice = sm.voices.find((v) => v.voiceIndex === cursor.voiceIndex);
    if (voice && voice.events.length > 0) {
      let t = 0;
      for (const ev of voice.events) {
        locations.push({
          measureId: mDef.id,
          tick: t,
          id: ev.id,
        });
        t += ev.duration;
      }
    } else {
      // Measure lacks this voice: place cursor at tick 0 ("no events" position)
      locations.push({
        measureId: mDef.id,
        tick: 0,
      });
    }
  }

  // Append position at the end of the last measure
  const lastMDef = score.measures[score.measures.length - 1];
  if (lastMDef) {
    const lastMLength = measureLengthTicks(lastMDef);
    locations.push({
      measureId: lastMDef.id,
      tick: lastMLength,
    });
  }

  if (locations.length === 0) return { ...cursor };

  // Locate closest matching index
  let currIdx = locations.findIndex(
    (loc) => loc.measureId === cursor.measureId && loc.tick === cursor.tick
  );
  if (currIdx === -1) {
    // If exact match not found, find closest index in the current measure <= cursor.tick
    const measureIndices: number[] = [];
    locations.forEach((loc, idx) => {
      if (loc.measureId === cursor.measureId) measureIndices.push(idx);
    });
    if (measureIndices.length > 0) {
      let best = measureIndices[0];
      for (const idx of measureIndices) {
        if (locations[idx].tick <= cursor.tick) {
          best = idx;
        }
      }
      currIdx = best;
    }
  }
  if (currIdx === -1) currIdx = 0;

  if (direction === 'next') {
    const nextIdx = Math.min(currIdx + 1, locations.length - 1);
    const loc = locations[nextIdx];
    return {
      staffId: cursor.staffId,
      measureId: loc.measureId,
      voiceIndex: cursor.voiceIndex,
      tick: loc.tick,
    };
  } else {
    const prevIdx = Math.max(0, currIdx - 1);
    const loc = locations[prevIdx];
    return {
      staffId: cursor.staffId,
      measureId: loc.measureId,
      voiceIndex: cursor.voiceIndex,
      tick: loc.tick,
    };
  }
}

/**
 * Snaps a cursor tick to the nearest preceding event start in the measure.
 */
export function snapCursor(
  score: Score,
  cursor: ScoreCursor,
  options?: { keepInsideRest?: boolean }
): ScoreCursor {
  const part = score.parts.find((p) => p.staves.some((s) => s.id === cursor.staffId));
  const staff = part?.staves.find((s) => s.id === cursor.staffId);
  const sm = staff?.measures[cursor.measureId];
  const voice = sm?.voices.find((v) => v.voiceIndex === cursor.voiceIndex);

  if (!voice || voice.events.length === 0) {
    return { ...cursor };
  }

  let bestTick = 0;
  let t = 0;
  for (const ev of voice.events) {
    if (t <= cursor.tick) {
      bestTick = t;
      // Mouse entry may point into a rest: the rest is split by the entry (M7b-6).
      if (options?.keepInsideRest && ev.kind === 'rest' && cursor.tick < t + ev.duration) {
        return { ...cursor };
      }
    } else {
      break;
    }
    t += ev.duration;
  }

  return { ...cursor, tick: bestTick };
}

/**
 * Switches the score cursor to a specific target voiceIndex (1..4).
 *
 * If the target voice exists in the measure, the tick snaps to the START of the
 * event of that voice sounding at the current tick (never forward).
 * If the target voice does not exist in the measure, a virtual cursor is kept
 * at the same tick (Decision D2).
 */
export function switchToVoice(
  score: Score,
  cursor: ScoreCursor,
  targetVoiceIndex: 1 | 2 | 3 | 4
): ScoreCursor {
  const part = score.parts.find((p) => p.staves.some((s) => s.id === cursor.staffId));
  const staff = part?.staves.find((s) => s.id === cursor.staffId);
  const sm = staff?.measures[cursor.measureId];
  const targetVoice = sm?.voices.find((v) => v.voiceIndex === targetVoiceIndex);

  if (!targetVoice || targetVoice.events.length === 0) {
    return {
      staffId: cursor.staffId,
      measureId: cursor.measureId,
      voiceIndex: targetVoiceIndex,
      tick: cursor.tick,
    };
  }

  let bestTick = 0;
  let t = 0;
  for (const ev of targetVoice.events) {
    const evStart = t;
    const evEnd = t + ev.duration;
    if (cursor.tick >= evStart && cursor.tick < evEnd) {
      bestTick = evStart;
      break;
    }
    if (evStart <= cursor.tick) {
      bestTick = evStart;
    }
    t = evEnd;
  }

  return {
    staffId: cursor.staffId,
    measureId: cursor.measureId,
    voiceIndex: targetVoiceIndex,
    tick: bestTick,
  };
}

/**
 * Cycles the score cursor to the next or previous voiceIndex (1 > 2 > 3 > 4 > 1).
 *
 * If the target voice exists in the measure, the tick snaps to the START of the
 * event of that voice sounding at the current tick (never forward).
 * If the target voice does not exist in the measure, a virtual cursor is kept
 * at the same tick (Decision D2).
 */
export function cycleVoice(
  score: Score,
  cursor: ScoreCursor,
  direction: 'next' | 'prev' = 'next'
): ScoreCursor {
  const currentVoiceIndex = cursor.voiceIndex ?? 1;
  let targetVoiceIndex: 1 | 2 | 3 | 4;
  if (direction === 'next') {
    targetVoiceIndex = (currentVoiceIndex === 4 ? 1 : (currentVoiceIndex + 1)) as 1 | 2 | 3 | 4;
  } else {
    targetVoiceIndex = (currentVoiceIndex === 1 ? 4 : (currentVoiceIndex - 1)) as 1 | 2 | 3 | 4;
  }

  return switchToVoice(score, cursor, targetVoiceIndex);
}

const STEP_DIATONIC: Record<PitchStep, number> = {
  C: 0,
  D: 1,
  E: 2,
  F: 3,
  G: 4,
  A: 5,
  B: 6,
};

/**
 * Calculates octave-nearest pitch from a keyboard letter name according to Western music rules.
 *
 * Chooses the octave with the minimum diatonic distance (-3..+3 steps) from the reference pitch.
 * With no previous pitch the reference is the note on the middle line of the clef (B4 treble, D3 bass, C4 alto, A3 tenor).
 * Accidental is automatically looked up from the current key signature.
 */
export function pitchFromLetter(
  letter: string,
  previousPitch: Pitch | null,
  clef: Clef,
  keySig: number,
  keyAlters?: KeyAlters
): Pitch {
  const step = letter.toUpperCase() as PitchStep;
  // First note of a staff: start from the note on the middle line of the clef (B4 treble, D3 bass, C4 alto)
  const ref = previousPitch ?? clefMiddleLinePitch(clef);

  const refDiatonic = ref.octave * 7 + STEP_DIATONIC[ref.step];

  let bestOctave = ref.octave;
  let minAbsDiff = Infinity;

  for (const oct of [ref.octave - 1, ref.octave, ref.octave + 1]) {
    const candidateDiatonic = oct * 7 + STEP_DIATONIC[step];
    const diff = candidateDiatonic - refDiatonic;

    if (diff >= -3 && diff <= 3) {
      bestOctave = oct;
      break;
    }
    if (Math.abs(diff) < minAbsDiff) {
      minAbsDiff = Math.abs(diff);
      bestOctave = oct;
    }
  }

  const alter = getKeySignatureAlter(step, keySig, keyAlters);
  return {
    step,
    octave: bestOctave,
    alter,
  };
}

/**
 * Moves the cursor to the staff above or below (flat order of all staves of the score),
 * keeping measure and voice. The tick snaps to the START of the event of that voice sounding at
 * the current tick in the target staff (never forward); a missing voice keeps the tick (D2).
 * At the first/last staff the cursor stays where it is (no wrap). Never mutates the score.
 */
export function moveCursorToStaff(
  score: Score,
  cursor: ScoreCursor,
  direction: 'up' | 'down'
): ScoreCursor {
  const staves = score.parts.flatMap((p) => p.staves);
  const idx = staves.findIndex((s) => s.id === cursor.staffId);
  if (idx < 0) return { ...cursor };
  const target = staves[idx + (direction === 'up' ? -1 : 1)];
  if (!target) return { ...cursor };
  return switchToVoice(score, { ...cursor, staffId: target.id }, cursor.voiceIndex);
}

/**
 * Finds the note event that sits immediately before the cursor in its voice (the one that was just
 * entered). Returns null when the previous event is a rest or there is none. Never mutates the score.
 */
export function findNoteBeforeCursor(score: Score, cursor: ScoreCursor | null): NoteEvent | null {
  if (!cursor) return null;
  const staff = findStaff(score, cursor.staffId);
  if (!staff) return null;
  const mIdx = score.measures.findIndex((m) => m.id === cursor.measureId);
  if (mIdx === -1) return null;

  for (let i = mIdx; i >= 0; i--) {
    const voice = staff.measures[score.measures[i].id]?.voices.find((v) => v.voiceIndex === cursor.voiceIndex);
    if (!voice) continue;
    let t = 0;
    let last: ScoreEvent | null = null;
    for (const ev of voice.events) {
      if (i === mIdx && t >= cursor.tick) break;
      last = ev;
      t += ev.duration;
    }
    if (last) return last.kind === 'note' ? (last as NoteEvent) : null;
  }
  return null;
}

/**
 * The pitch with the given letter that lies directly above the top pitch of a chord (strictly higher
 * in diatonic steps, at most an octave above). The accidental comes from the key signature.
 */
export function chordPitchAbove(top: Pitch, letter: string, keySig: number, keyAlters?: KeyAlters): Pitch {
  const step = letter.toUpperCase() as PitchStep;
  const topDiatonic = top.octave * 7 + STEP_DIATONIC[top.step];
  let octave = top.octave;
  while (octave * 7 + STEP_DIATONIC[step] <= topDiatonic) octave += 1;
  return { step, octave, alter: getKeySignatureAlter(step, keySig, keyAlters) };
}

/** Highest pitch of a list by diatonic position, then by alteration. */
export function topPitch(pitches: readonly Pitch[]): Pitch {
  return pitches.reduce((best, p) => {
    const a = p.octave * 7 + STEP_DIATONIC[p.step];
    const b = best.octave * 7 + STEP_DIATONIC[best.step];
    return a > b || (a === b && p.alter > best.alter) ? p : best;
  });
}

/**
 * The cursor a fresh editor starts with: the first staff, voice 1, start of the first measure. The single
 * place where "the first staff" is the intended default (not a fallback for a missing staff id).
 */
export function defaultCursor(score: Score): ScoreCursor | null {
  const staff = firstStaff(score);
  const measureId = score.measures[0]?.id;
  const voice1 = measureId ? staff?.measures[measureId]?.voices.find((v) => v.voiceIndex === 1) : undefined;
  if (staff && measureId && voice1) return { staffId: staff.id, voiceIndex: 1, measureId, tick: 0 };
  return null;
}

/** A tick span as a reduced fraction of a whole note ("1/8", "3/16"); 0 stays "0". Language neutral. */
export function formatNoteFraction(ticks: number): string {
  if (ticks <= 0) return '0';
  const whole = PPQ * 4;
  let a = ticks;
  let b = whole;
  while (b) [a, b] = [b, a % b];
  return `${ticks / a}/${whole / a}`;
}

/**
 * Detail for the "does not fit" message: the length of the note that was tried and the room left up to
 * the end of the measure, e.g. " (1/8 > 1/16)". Empty for other rejection reasons or an unknown measure.
 */
export function fitDetail(score: Score, cursor: ScoreCursor, baseType: BaseDurationType, dots: number): string {
  const mDef = score.measures.find((m) => m.id === cursor.measureId);
  if (!mDef) return '';
  const wanted = durationTicks(baseType, dots);
  const left = measureTicks(mDef.timeSig) - cursor.tick;
  if (wanted <= left) return '';
  return ` (${formatNoteFraction(wanted)} > ${formatNoteFraction(left)})`;
}
