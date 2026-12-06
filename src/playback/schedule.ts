// SPDX-License-Identifier: GPL-3.0-or-later
import { PPQ, measureTicks } from '../core/time';
import { Pitch, Score } from '../core/model';
import { soundingOffsetSemitones, staffKeyAlters, staffKeySig } from '../core/transposition';
import { timbreFamily } from './mixer';
import { ornamentNotes } from './ornamentNotes';

/** Delay between the notes of a rolled chord (M22), shortened for short chords. */
const ARPEGGIO_STEP_SECONDS = 0.04;
import { buildPedals, shiftPedals } from './pedal';
import { pitchToMidi } from './pitch';
import { expandRepeats } from './repeats';
import { defaultHairpinTarget, hairpinVelocity } from './hairpinVelocity';
import { FERMATA_FACTOR, makeTimeWarp, type WarpPoint } from './timeWarp';
import {
  BuildScheduleOptions,
  MeasureStartTime,
  ScheduledNote,
  ScheduleResult,
} from './types';

const DYNAMICS_VELOCITY: Record<string, number> = {
  pp: 0.25,
  p: 0.4,
  mp: 0.55,
  mf: 0.7,
  f: 0.85,
  ff: 1.0,
  sfz: 0.95,
  fp: 0.85,
};

const DEFAULT_TEMPO = { bpm: 120, beatUnit: 1.0 };

/** Longest sounding length of one acciaccatura, in ticks (a 32nd note). */
const ACCIACCATURA_MAX_TICKS = 120;

/**
 * Lengths, in ticks, of the grace notes of a main note (M7c-3b, "v1 convention"). The grace notes take their time
 * from the main note, so the metrical positions of the normal notes do not move:
 * - an acciaccatura sounds for at most a 32nd note;
 * - an appoggiatura takes an equal share of half of the main note.
 * The share is `mainTicks / (2 * count)` for both, so the whole group never takes more than half of the main note.
 */
export function graceTicks(
  graces: ReadonlyArray<{ kind: 'acciaccatura' | 'appoggiatura' }>,
  mainTicks: number
): number[] {
  const share = mainTicks / (2 * Math.max(1, graces.length));
  return graces.map((g) => (g.kind === 'acciaccatura' ? Math.min(ACCIACCATURA_MAX_TICKS, share) : share));
}
const DEFAULT_VELOCITY = 0.7;

function pitchesMatch(p1: Pitch[], p2: Pitch[]): boolean {
  if (p1.length !== p2.length) return false;
  return p1.every((pitch, idx) => {
    const other = p2[idx];
    return (
      pitch.step === other.step &&
      pitch.octave === other.octave &&
      (pitch.alter ?? 0) === (other.alter ?? 0)
    );
  });
}

export let scheduleBuildCounter = 0;

export function resetScheduleBuildCounter(): void {
  scheduleBuildCounter = 0;
}

const scheduleMemoCache = new WeakMap<Score, ScheduleResult>();

/**
 * Playing style after the text marks of an event (M11-3): "pizz." / "pizz" switches to plucked notes, "arco" back to the
 * normal sound. Case and a final full stop do not matter; any other text changes nothing.
 */
export function pluckedAfterTexts(texts: ReadonlyArray<{ text: string }> | undefined, current: boolean): boolean {
  let plucked = current;
  for (const mark of texts ?? []) {
    const word = mark.text.trim().toLowerCase().replace(/\.$/, '');
    if (word === 'pizz') plucked = true;
    else if (word === 'arco') plucked = false;
  }
  return plucked;
}

interface HairpinSpan {
  id: string;
  type: 'crescendo' | 'diminuendo';
  startEventId: string;
  /** Score position (ticks from the start of the score, repeats not expanded) of the first and last event. */
  startTick: number;
  endTick: number;
  /** Velocity of the next written dynamic that closes the hairpin, or null when there is none. */
  target: number | null;
}

/**
 * Positions of the hairpins of one staff (M11-1). Positions are score ticks, so a hairpin inside a repeated section
 * ramps the same way on every pass. Empty plan for a staff without hairpins (no work done).
 */
function planHairpins(score: Score, staff: Score['parts'][number]['staves'][number]): {
  spans: HairpinSpan[];
  tickOf: Map<string, number>;
} {
  const hairpins = staff.hairpins ?? [];
  const tickOf = new Map<string, number>();
  if (hairpins.length === 0) return { spans: [], tickOf };

  const dynamics: Array<{ tick: number; velocity: number }> = [];
  const positions = new Set<number>();
  let offset = 0;
  for (const mDef of score.measures) {
    const sm = staff.measures[mDef.id];
    for (const voice of sm?.voices ?? []) {
      let tick = offset;
      for (const ev of voice.events) {
        if (!tickOf.has(ev.id)) tickOf.set(ev.id, tick);
        positions.add(tick);
        if (ev.kind === 'note' && ev.dynamic && DYNAMICS_VELOCITY[ev.dynamic] !== undefined) {
          dynamics.push({ tick, velocity: DYNAMICS_VELOCITY[ev.dynamic] });
        }
        tick += ev.duration;
      }
    }
    offset += mDef.actualTicks ?? measureTicks(mDef.timeSig);
  }
  dynamics.sort((a, b) => a.tick - b.tick);
  const sortedPositions = Array.from(positions).sort((a, b) => a - b);

  const spans: HairpinSpan[] = [];
  for (const h of hairpins) {
    const startTick = tickOf.get(h.startEventId);
    const endTick = tickOf.get(h.endEventId);
    if (startTick === undefined || endTick === undefined || endTick <= startTick) continue;
    // A written dynamic on an event after the start, up to the first event after the end, closes the hairpin.
    const firstAfterEnd = sortedPositions.find((p) => p > endTick) ?? Infinity;
    const closing = dynamics.find((d) => d.tick > startTick && d.tick <= firstAfterEnd);
    spans.push({
      id: h.id,
      type: h.type,
      startEventId: h.startEventId,
      startTick,
      endTick,
      target: closing ? closing.velocity : null,
    });
  }
  return { spans, tickOf };
}

/**
 * Builds a deterministic, sorted schedule of notes from a score.
 * Pure function: no Tone.js or audio engine dependencies.
 */
export function buildSchedule(
  score: Score,
  options: BuildScheduleOptions = {}
): ScheduleResult {
  const tuning = score.meta.tuning;
  const isDefaultOptions = !options.fromEventId;
  if (isDefaultOptions && scheduleMemoCache.has(score)) {
    return scheduleMemoCache.get(score)!;
  }

  scheduleBuildCounter++;
  // 1. Calculate measure start times and per-measure tempo (expanding repeats if present)
  const hasRepeats = score.measures.some((m) => m.repeatStart || m.repeatEnd || m.volta || m.navigation?.jump);
  const sequence = hasRepeats
    ? expandRepeats(score)
    : score.measures.map((m, idx) => ({ id: m.id, measureIndex: idx, measureDef: m, pass: 1 }));

  const measureStarts: MeasureStartTime[] = [];
  const measureDurations: number[] = [];
  const measureTempos: Array<{ bpm: number; beatUnit: number }> = [];

  // Precompute base tempo for each measure in the score
  const baseTempos: Array<{ bpm: number; beatUnit: number }> = [];
  let scanTempo = DEFAULT_TEMPO;
  for (const m of score.measures) {
    if (m.tempo) {
      scanTempo = {
        bpm: m.tempo.bpm,
        beatUnit: m.tempo.beatUnit ?? 1.0,
      };
    }
    baseTempos.push(scanTempo);
  }

  let accumulatedSeconds = 0;

  for (let sIdx = 0; sIdx < sequence.length; sIdx++) {
    const { measureIndex, measureDef: mDef } = sequence[sIdx];
    const currentTempo = baseTempos[measureIndex] ?? DEFAULT_TEMPO;
    measureTempos.push(currentTempo);
    measureStarts.push({
      measureId: mDef.id,
      startSeconds: accumulatedSeconds,
    });

    // Seconds per tick = 60 / (bpm * beatUnit * PPQ)
    const secondsPerTick = 60 / (currentTempo.bpm * currentTempo.beatUnit * PPQ);
    const mTicks = mDef.actualTicks ?? measureTicks(mDef.timeSig);
    const mDurationSeconds = mTicks * secondsPerTick;
    measureDurations.push(mDurationSeconds);
    accumulatedSeconds += mDurationSeconds;
  }

  // 1b. Fermatas (M11-1): the held event ends later and everything after it moves, in all staves together.
  const rawMeasureStarts = measureStarts.map((m) => m.startSeconds);
  const warpPoints: WarpPoint[] = [];
  for (let sIdx = 0; sIdx < sequence.length; sIdx++) {
    const mDef = sequence[sIdx].measureDef;
    const tempo = measureTempos[sIdx];
    const secondsPerTick = 60 / (tempo.bpm * tempo.beatUnit * PPQ);
    for (const part of score.parts) {
      for (const staff of part.staves) {
        const sm = staff.measures[mDef.id];
        if (!sm) continue;
        for (const voice of sm.voices) {
          let tick = 0;
          for (const ev of voice.events) {
            tick += ev.duration;
            if (ev.fermata) {
              warpPoints.push({
                at: rawMeasureStarts[sIdx] + tick * secondsPerTick,
                extra: ev.duration * secondsPerTick * (FERMATA_FACTOR - 1),
              });
            }
          }
        }
      }
    }
  }
  const warped = warpPoints.length > 0;
  const warp = makeTimeWarp(warpPoints);
  if (warped) {
    for (let i = 0; i < measureStarts.length; i++) measureStarts[i].startSeconds = warp(rawMeasureStarts[i]);
  }

  const rawTotalSeconds = warped ? warp(accumulatedSeconds) : accumulatedSeconds;
  const eventTimes = new Map<string, { startSeconds: number; endSeconds: number }>();
  const eventRanges = new Map<string, Array<{ startSeconds: number; endSeconds: number }>>();
  const scheduledNotes: ScheduledNote[] = [];

  // 2. Process each part, staff, and voice
  for (const part of score.parts) {
    /** Notes are written pitch; a transposing instrument sounds at another pitch (M9b-4). */
    // A single-sound percussion part (M15-9) plays its key on the percussion channel: no shift, no detune, no ornaments
    const drumKey = part.drumKey;
    const keyOf = (p: Pitch): { midi: number; detuneCents: number } => (drumKey !== undefined ? { midi: drumKey, detuneCents: 0 } : pitchToMidi(p, tuning));
    const partChannel = drumKey !== undefined ? 9 : part.midiChannel;
    const soundingShift = drumKey !== undefined ? 0 : soundingOffsetSemitones(part.transposition);
    const stringInstrument = timbreFamily(part.instrument ?? 'default') === 'strings';
    for (const staff of part.staves) {
      // Collect event IDs under slurs on this staff for legato playback
      const slurredEventIds = new Set<string>();
      const slurredToNextEventIds = new Set<string>();
      if (staff.slurs && staff.slurs.length > 0) {
        const staffEvents: string[] = [];
        for (const mDef of score.measures) {
          const sm = staff.measures[mDef.id];
          if (sm) {
            for (const v of sm.voices) {
              for (const ev of v.events) {
                staffEvents.push(ev.id);
              }
            }
          }
        }
        for (const slur of staff.slurs) {
          const startIdx = staffEvents.indexOf(slur.startEventId);
          const endIdx = staffEvents.indexOf(slur.endEventId);
          if (startIdx >= 0 && endIdx >= startIdx) {
            for (let i = startIdx; i <= endIdx; i++) {
              slurredEventIds.add(staffEvents[i]);
              if (i < endIdx) {
                slurredToNextEventIds.add(staffEvents[i]);
              }
            }
          }
        }
      }

      // Find unique voice indices across measures on this staff
      const voiceIndicesSet = new Set<number>();
      for (const mDef of score.measures) {
        const sm = staff.measures[mDef.id];
        if (sm) {
          for (const v of sm.voices) {
            voiceIndicesSet.add(v.voiceIndex);
          }
        }
      }
      const voiceIndices = voiceIndicesSet.size > 0 ? Array.from(voiceIndicesSet).sort((a, b) => a - b) : [1];

      const hairpinPlan = planHairpins(score, staff);

      for (const targetVoiceIndex of voiceIndices) {
        let currentVelocity = DEFAULT_VELOCITY;
        /** "pizz." is active (M11-3, string instruments only, per voice). */
        let plucked = false;
        /** Velocity at the start of each hairpin that is being played in this voice. */
        const hairpinStartVelocity = new Map<string, number>();
        // Map to track active tied notes by pitch string key
        let activeTies: Array<{
          note: ScheduledNote;
          pitches: Pitch[];
        }> | null = null;

        for (let sIdx = 0; sIdx < sequence.length; sIdx++) {
          const mDef = sequence[sIdx].measureDef;
          const sm = staff.measures[mDef.id];
          if (!sm) continue;
          const voice = sm.voices.find((v) => v.voiceIndex === targetVoiceIndex);
          if (!voice) continue;

          const tempo = measureTempos[sIdx];
          const secondsPerTick = 60 / (tempo.bpm * tempo.beatUnit * PPQ);
          let currentTick = 0;
          const mStartSec = rawMeasureStarts[sIdx];

          for (const ev of voice.events) {
            const rawStartSeconds = mStartSec + currentTick * secondsPerTick;
            const evStartSeconds = warped ? warp(rawStartSeconds) : rawStartSeconds;
            const evDurationSeconds = warped
              ? warp(mStartSec + (currentTick + ev.duration) * secondsPerTick) - evStartSeconds
              : ev.duration * secondsPerTick;
            const evEndSeconds = evStartSeconds + evDurationSeconds;

            const existingRanges = eventRanges.get(ev.id) ?? [];
            existingRanges.push({
              startSeconds: evStartSeconds,
              endSeconds: evEndSeconds,
            });
            eventRanges.set(ev.id, existingRanges);

            if (!eventTimes.has(ev.id)) {
              eventTimes.set(ev.id, {
                startSeconds: evStartSeconds,
                endSeconds: evEndSeconds,
              });
            }

            currentTick += ev.duration;
            if (stringInstrument) plucked = pluckedAfterTexts(ev.texts, plucked);
            const styleField = plucked ? ({ style: 'plucked' } as const) : {};

            if (ev.kind === 'rest') {
              // Rests clear any broken ties
              activeTies = null;
              continue;
            }

            if (ev.kind === 'note') {
              // Hairpin (M11-1): which hairpin of this staff, if any, this note sits in
              const pos = hairpinPlan.spans.length > 0 ? hairpinPlan.tickOf.get(ev.id) : undefined;
              let span: HairpinSpan | undefined;
              for (const candidate of hairpinPlan.spans) {
                if (pos !== undefined && pos >= candidate.startTick && pos <= candidate.endTick) {
                  span = candidate;
                  break;
                }
                hairpinStartVelocity.delete(candidate.id);
              }
              if (span && !hairpinStartVelocity.has(span.id) && ev.id !== span.startEventId) {
                hairpinStartVelocity.set(span.id, currentVelocity);
              }

              // Dynamic marking update and persistence
              if (ev.dynamic && DYNAMICS_VELOCITY[ev.dynamic] !== undefined) {
                currentVelocity = DYNAMICS_VELOCITY[ev.dynamic];
              }

              if (span && pos !== undefined) {
                if (!hairpinStartVelocity.has(span.id)) hairpinStartVelocity.set(span.id, currentVelocity);
                const startVelocity = hairpinStartVelocity.get(span.id)!;
                const target = span.target ?? defaultHairpinTarget(startVelocity, span.type);
                currentVelocity = hairpinVelocity(
                  startVelocity,
                  target,
                  (pos - span.startTick) / (span.endTick - span.startTick)
                );
              }

              let noteVelocity = currentVelocity;
              const hasAccent = ev.articulations?.includes('accent');
              const hasMarcato = ev.articulations?.includes('marcato');
              const hasTenuto = ev.articulations?.includes('tenuto');
              const hasStaccato = ev.articulations?.includes('staccato');

              if (hasAccent) {
                noteVelocity = Math.min(1.0, noteVelocity + 0.15);
              } else if (hasMarcato) {
                noteVelocity = Math.min(1.0, noteVelocity + 0.25);
              }
              if (hasTenuto) {
                noteVelocity = Math.min(1.0, noteVelocity + 0.05);
              }

              let soundingDuration = evDurationSeconds;
              if (slurredEventIds.has(ev.id)) {
                // Legato slur: staccato does NOT shorten notes inside a slur;
                // non-terminal slurred notes overlap by 10ms into the next note.
                soundingDuration = slurredToNextEventIds.has(ev.id)
                  ? evDurationSeconds + 0.010
                  : evDurationSeconds;
              } else if (hasStaccato) {
                soundingDuration = Math.max(0.05, evDurationSeconds * 0.5);
              } else if (hasMarcato) {
                soundingDuration = Math.max(0.05, evDurationSeconds * 0.75);
              } else if (hasTenuto) {
                soundingDuration = evDurationSeconds;
              }

              // Check if this note continues a tie from previous note
              let tied = false;
              if (activeTies && activeTies.length > 0) {
                const tieMatch = activeTies.find((t) => pitchesMatch(t.pitches, ev.pitches));
                if (tieMatch) {
                  // Extend existing sounding note
                  tieMatch.note.durationSeconds += evDurationSeconds;
                  if (Array.isArray(tieMatch.note.eventId)) {
                    tieMatch.note.eventId.push(ev.id);
                  } else {
                    tieMatch.note.eventId = [tieMatch.note.eventId, ev.id];
                  }

                  if (ev.tiedToNext) {
                    // Continue tie forward
                    tied = true;
                  } else {
                    // Tie ends here
                    activeTies = activeTies.filter((t) => t !== tieMatch);
                    tied = true;
                  }
                }
              }

              if (!tied) {
                activeTies = null;
                const newTiedNotes: Array<{ note: ScheduledNote; pitches: Pitch[] }> = [];

                // Grace notes (M7c-3b): sounded first, taken out of the main note's own time
                let graceSeconds = 0;
                if (ev.graces && ev.graces.length > 0) {
                  const lengths = graceTicks(ev.graces, ev.duration);
                  let graceStart = evStartSeconds;
                  for (let gIdx = 0; gIdx < ev.graces.length; gIdx++) {
                    const gSeconds = lengths[gIdx] * secondsPerTick;
                    const { midi: gMidi, detuneCents: gDetune } = keyOf(ev.graces[gIdx].pitch);
                    const gSounding = gMidi + soundingShift;
                    scheduledNotes.push({
                      eventId: ev.id,
                      partId: part.id,
                      midi: gSounding,
                      detuneCents: gDetune,
                      startSeconds: graceStart,
                      durationSeconds: gSeconds,
                      velocity: noteVelocity,
                      midiChannel: partChannel,
                      ...styleField,
                    });
                    graceStart += gSeconds;
                  }
                  graceSeconds = graceStart - evStartSeconds;
                }

                // Ornament sign (M11-2): the highest pitch is replaced by its note group, inside the written duration.
                // Not on a tied note and not together with grace notes (v1).
                let ornamentIndex = -1;
                let ornamentGroup: ReturnType<typeof ornamentNotes> = null;
                if (ev.ornament && drumKey === undefined && !ev.tiedToNext && graceSeconds === 0 && ev.pitches.length > 0) {
                  ornamentIndex = ev.pitches.reduce(
                    (best, p, i) => (keyOf(p).midi > keyOf(ev.pitches[best]).midi ? i : best),
                    0
                  );
                  ornamentGroup = ornamentNotes(
                    ev.pitches[ornamentIndex],
                    ev.ornament,
                    staffKeySig(score, staff.id, mDef.id),
                    evDurationSeconds / secondsPerTick,
                    staffKeyAlters(score, staff.id, mDef.id)
                  );
                }

                for (let pIdx = 0; pIdx < ev.pitches.length; pIdx++) {
                  const pitch = ev.pitches[pIdx];
                  if (pIdx === ornamentIndex && ornamentGroup) {
                    ornamentGroup.forEach((sub, subIdx) => {
                      const { midi: subWritten, detuneCents: subDetune } = keyOf(sub.pitch);
                      const subStart = evStartSeconds + sub.startTick * secondsPerTick;
                      const isLast = subIdx === ornamentGroup!.length - 1;
                      scheduledNotes.push({
                        eventId: ev.id,
                        partId: part.id,
                        midi: subWritten + soundingShift,
                        detuneCents: subDetune,
                        startSeconds: subStart,
                        durationSeconds: isLast
                          ? Math.max(0.02, evStartSeconds + soundingDuration - subStart)
                          : sub.durationTicks * secondsPerTick,
                        velocity: noteVelocity,
                        midiChannel: partChannel,
                        ...styleField,
                      });
                    });
                    continue;
                  }
                  const { midi: written, detuneCents } = keyOf(pitch);
                  const midi = written + soundingShift;
                  // Arpeggio (M22): the chord is rolled, lowest first (roll, up) or highest first (down)
                  let rollOffset = 0;
                  if (ev.arpeggio && ev.pitches.length > 1) {
                    const order = ev.pitches.map((p, i) => ({ i, m: keyOf(p).midi })).sort((a, b) => a.m - b.m);
                    const rank = order.findIndex((o) => o.i === pIdx);
                    const step = Math.min(ARPEGGIO_STEP_SECONDS, soundingDuration / (ev.pitches.length * 3));
                    rollOffset = (ev.arpeggio === 'down' ? ev.pitches.length - 1 - rank : rank) * step;
                  }
                  const scheduled: ScheduledNote = {
                    eventId: ev.tiedToNext ? [ev.id] : ev.id,
                    partId: part.id,
                    midi,
                    detuneCents,
                    startSeconds: evStartSeconds + graceSeconds + rollOffset,
                    durationSeconds:
                      graceSeconds > 0 ? Math.max(0.02, soundingDuration - graceSeconds - rollOffset) : rollOffset > 0 ? Math.max(0.02, soundingDuration - rollOffset) : soundingDuration,
                    velocity: noteVelocity,
                    midiChannel: partChannel,
                    ...styleField,
                  };
                  scheduledNotes.push(scheduled);

                  if (ev.tiedToNext) {
                    newTiedNotes.push({ note: scheduled, pitches: ev.pitches });
                  }
                }

                if (newTiedNotes.length > 0) {
                  activeTies = newTiedNotes;
                }
              }
            }
          }
        }
      }
    }
  }

  // Piano pedals (M14-4), from the played times of their events.
  const pedals = buildPedals(score, eventRanges);

  // 3. Sort all notes chronologically by startSeconds, then midi
  scheduledNotes.sort((a, b) => {
    if (Math.abs(a.startSeconds - b.startSeconds) > 1e-6) {
      return a.startSeconds - b.startSeconds;
    }
    return a.midi - b.midi;
  });

  // 4. Handle fromEventId (relative offset)
  if (options.fromEventId && eventTimes.has(options.fromEventId)) {
    const fromTime = eventTimes.get(options.fromEventId)!;
    const offset = fromTime.startSeconds;

    const filteredNotes = scheduledNotes
      .filter((n) => n.startSeconds >= offset - 1e-6)
      .map((n) => ({
        ...n,
        startSeconds: Math.max(0, n.startSeconds - offset),
      }));

    const adjustedMeasureStarts = measureStarts.map((m) => ({
      measureId: m.measureId,
      startSeconds: m.startSeconds - offset,
    }));

    const adjustedEventTimes = new Map<string, { startSeconds: number; endSeconds: number }>();
    for (const [id, range] of eventTimes.entries()) {
      adjustedEventTimes.set(id, {
        startSeconds: range.startSeconds - offset,
        endSeconds: range.endSeconds - offset,
      });
    }

    const adjustedEventRanges = new Map<string, Array<{ startSeconds: number; endSeconds: number }>>();
    for (const [id, ranges] of eventRanges.entries()) {
      const shifted = ranges
        .filter((r) => r.endSeconds >= offset - 1e-6)
        .map((r) => ({
          startSeconds: Math.max(0, r.startSeconds - offset),
          endSeconds: Math.max(0, r.endSeconds - offset),
        }));
      if (shifted.length > 0) {
        adjustedEventRanges.set(id, shifted);
      }
    }

    const shiftedPedals = shiftPedals(pedals, offset);

    return {
      notes: filteredNotes,
      totalSeconds: Math.max(0, rawTotalSeconds - offset),
      measureStarts: adjustedMeasureStarts,
      eventTimes: adjustedEventTimes,
      eventRanges: adjustedEventRanges,
      ...(shiftedPedals.length > 0 ? { pedals: shiftedPedals } : {}),
    };
  }

  const res: ScheduleResult = {
    notes: scheduledNotes,
    totalSeconds: rawTotalSeconds,
    measureStarts,
    eventTimes,
    eventRanges,
    ...(pedals.length > 0 ? { pedals } : {}),
  };
  if (isDefaultOptions) {
    scheduleMemoCache.set(score, res);
  }
  return res;
}
