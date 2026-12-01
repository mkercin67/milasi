// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Metronome clicks and the count-in (M11-4). Pure functions of the score and its schedule.
 *
 * A beat is the unit the time signature names (quarter in 4/4 and 3/4, half in 2/2, eighth in 3/8 and 5/8); in compound
 * meters (6/8, 9/8, 12/8, 9/16 ...) it is the dotted group of three. The tempo box says how long a quarter note is
 * (`beatUnit` 1 = quarter, 1.5 = dotted quarter), so the click grid follows every tempo change.
 */

import type { MeasureDef, Score } from '../core/model';
import { PPQ, measureTicks } from '../core/time';
import type { ScheduleResult } from './types';

export interface Click {
  /** Seconds on the schedule clock. */
  t: number;
  /** First beat of a bar. */
  accent: boolean;
}

export interface BarClicks {
  beats: number;
  beatSeconds: number;
}

/** Length of one click beat in quarter notes. */
export function quartersPerBeat(timeSig: { num: number; den: number }): number {
  const { num, den } = timeSig;
  if (den === 8 && num >= 6 && num % 3 === 0) return 1.5;
  if (den === 16 && num >= 9 && num % 3 === 0) return 0.75;
  return 4 / den;
}

function tempoOfMeasures(score: Score): Array<{ bpm: number; beatUnit: number }> {
  const out: Array<{ bpm: number; beatUnit: number }> = [];
  let tempo = { bpm: 120, beatUnit: 1 };
  for (const m of score.measures) {
    if (m.tempo) tempo = { bpm: m.tempo.bpm, beatUnit: m.tempo.beatUnit ?? 1 };
    out.push(tempo);
  }
  return out;
}

function barClicks(mDef: MeasureDef, tempo: { bpm: number; beatUnit: number }): BarClicks {
  const qpb = quartersPerBeat(mDef.timeSig);
  const quarters = (mDef.actualTicks ?? measureTicks(mDef.timeSig)) / PPQ;
  const secondsPerQuarter = 60 / (tempo.bpm * tempo.beatUnit);
  return { beats: Math.max(1, Math.ceil(quarters / qpb - 1e-9)), beatSeconds: qpb * secondsPerQuarter };
}

/**
 * The clicks of the whole schedule, in time order. A bar that starts before the play start (playing from the middle of a
 * bar) keeps its beat grid; only the clicks at or after time 0 are returned.
 */
export function clickTimes(score: Score, schedule: ScheduleResult): Click[] {
  const tempos = tempoOfMeasures(score);
  const clicks: Click[] = [];
  for (const start of schedule.measureStarts) {
    const index = score.measures.findIndex((m) => m.id === start.measureId);
    if (index < 0) continue;
    const { beats, beatSeconds } = barClicks(score.measures[index], tempos[index]);
    for (let i = 0; i < beats; i++) {
      const t = start.startSeconds + i * beatSeconds;
      if (t >= -1e-6) clicks.push({ t, accent: i === 0 });
    }
  }
  return clicks;
}

/** One bar of the measure that holds the schedule time 0 (the bar a count-in counts). */
export function countInBar(score: Score, schedule: ScheduleResult): BarClicks {
  const tempos = tempoOfMeasures(score);
  let index = 0;
  for (const start of schedule.measureStarts) {
    if (start.startSeconds > 1e-6) break;
    const found = score.measures.findIndex((m) => m.id === start.measureId);
    if (found >= 0) index = found;
  }
  return barClicks(score.measures[index], tempos[index]);
}
