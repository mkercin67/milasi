// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Score-wide time warp for fermatas (M11-1).
 *
 * A fermata holds its event for FERMATA_FACTOR times its written length and everything after it moves later, in ALL
 * staves (the parts stop together). The extra time is inserted where the fermata event ends: a note that ends there
 * (in any staff) is stretched, a note that starts there starts later. Times are in seconds of the unwarped clock.
 */

/** The held event sounds this many times its written length. */
export const FERMATA_FACTOR = 2;

/** Extra seconds `extra` inserted at the unwarped time `at`. */
export interface WarpPoint {
  at: number;
  extra: number;
}

const EPS = 1e-9;

export type TimeWarp = (seconds: number) => number;

/**
 * Builds the warp function. Points at the same moment (several staves with a fermata on the same beat) count once,
 * with the longest hold. Without points the function returns its argument unchanged.
 */
export function makeTimeWarp(points: readonly WarpPoint[]): TimeWarp {
  if (points.length === 0) return (t) => t;
  const merged = new Map<number, WarpPoint>();
  for (const p of points) {
    const key = Math.round(p.at * 1e6);
    const prev = merged.get(key);
    if (!prev || p.extra > prev.extra) merged.set(key, p);
  }
  const sorted = Array.from(merged.values()).sort((a, b) => a.at - b.at);
  return (t) => {
    let total = 0;
    for (const p of sorted) {
      if (p.at <= t + EPS) total += p.extra;
      else break;
    }
    return t + total;
  };
}
