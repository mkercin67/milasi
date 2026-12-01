// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Velocity of notes inside a crescendo or diminuendo hairpin (M11-1).
 *
 * The velocity moves in a straight line from the level at the start of the hairpin to a target level at its end.
 * Target: the next written dynamic if one comes before the hairpin ends or on the first event after it; otherwise two
 * steps up (crescendo) or down (diminuendo) on the pp..ff scale.
 */

/** The pp, p, mp, mf, f, ff velocities (same numbers as the written dynamics in schedule.ts). */
const DYNAMIC_SCALE: readonly number[] = [0.25, 0.4, 0.55, 0.7, 0.85, 1.0];
/** Steps taken when no later dynamic gives the target. */
export const HAIRPIN_DEFAULT_STEPS = 2;

function nearestStep(velocity: number): number {
  let best = 0;
  for (let i = 1; i < DYNAMIC_SCALE.length; i++) {
    if (Math.abs(DYNAMIC_SCALE[i] - velocity) < Math.abs(DYNAMIC_SCALE[best] - velocity)) best = i;
  }
  return best;
}

/** Target velocity when no written dynamic follows: two scale steps from the start level, clamped to the scale. */
export function defaultHairpinTarget(startVelocity: number, type: 'crescendo' | 'diminuendo'): number {
  const step = nearestStep(startVelocity) + (type === 'crescendo' ? HAIRPIN_DEFAULT_STEPS : -HAIRPIN_DEFAULT_STEPS);
  return DYNAMIC_SCALE[Math.max(0, Math.min(DYNAMIC_SCALE.length - 1, step))];
}

/** Straight line from `start` to `target`; `fraction` is 0 at the start of the hairpin and 1 at its end. */
export function hairpinVelocity(start: number, target: number, fraction: number): number {
  const f = Math.max(0, Math.min(1, fraction));
  return Math.max(0, Math.min(1, start + (target - start) * f));
}
