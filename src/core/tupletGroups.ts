// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Tuplet groups (M21b). A group is a run of consecutive events of one voice that share a ratio `actual:normal` and
 * together last `actual` equal units, the unit being a plain note value (quarter, eighth, ...): a triplet of three
 * eighths, or an UNEQUAL group such as a quarter and an eighth, or an eighth, two sixteenths and an eighth.
 *
 * Rule: with S the sum of the written (nominal) lengths of the events so far, the group is complete when S / actual is a
 * plain note length (a power-of-two fraction of a whole note) that is not shorter than the shortest event of the group.
 * For equal events this closes after exactly `actual` of them (three sixteenths do not close a 6:4 group, because their
 * unit would be a thirty-second, shorter than the notes). The first complete prefix ends the group.
 */
import { BaseDurationType } from './model';
import { durationTicks } from './time';

const PLAIN_LENGTHS: readonly number[] = (['whole', 'half', 'quarter', 'eighth', '16th', '32nd'] as BaseDurationType[]).map((t) => durationTicks(t));

/** Written (nominal) length of an event in ticks, without the tuplet ratio. */
export const nominalTicks = (ev: { baseType: string; dots: number }): number => durationTicks(ev.baseType as BaseDurationType, ev.dots);

/** True when `sum` written ticks of events whose shortest is `min` make a complete group of `actual` units. */
export function isCompleteTupletSum(actual: number, sum: number, min: number): boolean {
  if (actual < 2 || sum <= 0 || sum % actual !== 0) return false;
  const unit = sum / actual;
  return PLAIN_LENGTHS.includes(unit) && unit >= min;
}

export interface TupletRange {
  /** Index of the first event and one past the last event, in the voice. */
  start: number;
  end: number;
  actual: number;
  normal: number;
  complete: boolean;
}

interface TupletEventLike {
  baseType: string;
  dots: number;
  tuplet?: { actual: number; normal: number };
  tupletStart?: true;
}

/**
 * The tuplet groups of one voice in reading order; a group that never completes is listed with `complete: false`.
 * A run of events with the same ratio is cut at every event that carries `tupletStart`; each part that begins with such an
 * event is ONE group (a quarter and an eighth, or an eighth, two sixteenths and an eighth). A part without the marker
 * (imported files, older scores) is cut by the first-complete-prefix rule described at the top of this file.
 */
export function tupletRanges(events: readonly TupletEventLike[]): TupletRange[] {
  const out: TupletRange[] = [];
  let i = 0;
  while (i < events.length) {
    const t = events[i].tuplet;
    if (!t || !(Number.isInteger(t.actual) && Number.isInteger(t.normal) && t.actual >= 2 && t.normal >= 1)) {
      i++;
      continue;
    }
    // the run of this ratio, cut before the next marked event
    let end = i + 1;
    while (end < events.length && events[end].tuplet?.actual === t.actual && events[end].tuplet?.normal === t.normal && events[end].tupletStart !== true) end++;
    if (events[i].tupletStart === true) {
      let sum = 0;
      let min = Infinity;
      for (let k = i; k < end; k++) {
        const n = nominalTicks(events[k]);
        sum += n;
        min = Math.min(min, n);
      }
      out.push({ start: i, end, actual: t.actual, normal: t.normal, complete: isCompleteTupletSum(t.actual, sum, min) });
      i = end;
      continue;
    }
    let sum = 0;
    let min = Infinity;
    let j = i;
    let done = false;
    while (j < end) {
      const n = nominalTicks(events[j]);
      sum += n;
      min = Math.min(min, n);
      j++;
      if (isCompleteTupletSum(t.actual, sum, min)) {
        done = true;
        break;
      }
    }
    out.push({ start: i, end: j, actual: t.actual, normal: t.normal, complete: done });
    i = j;
  }
  return out;
}

/** Plain rests (written lengths, largest first) that add up to `nominal` ticks, or null when that is not possible without dots. */
export function plainRestTypes(nominal: number): BaseDurationType[] | null {
  const types: BaseDurationType[] = ['whole', 'half', 'quarter', 'eighth', '16th', '32nd'];
  const out: BaseDurationType[] = [];
  let left = nominal;
  for (const t of types) {
    const len = durationTicks(t);
    while (left >= len) {
      out.push(t);
      left -= len;
    }
  }
  return left === 0 ? out : null;
}
