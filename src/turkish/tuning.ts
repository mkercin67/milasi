// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The AEU tuning setting of a score (M15-8): in a Turkish score the plain sharp is the bakiye sharp (4 komas) and the
 * plain flat is the küçük mücenneb flat (5 komas). Only the sounding value changes; drawing and saved pitches do not.
 */
import { komaToAlter } from './koma';

/** The tunings a score can ask for; absent means equal temperament (a plain sharp is one semitone). */
export type ScoreTuning = 'aeu';

export function isScoreTuning(value: unknown): value is ScoreTuning {
  return value === 'aeu';
}

/**
 * The alteration, in semitones, a pitch sounds with under the tuning. With AEU a plain sharp (exactly 1) is 4 komas
 * and a plain flat (exactly -1) is 5 komas; the natural, the koma signs and the double signs (9 komas = 2 semitones in
 * both systems) are unchanged, and so is every score with no tuning.
 */
export function soundingAlter(alter: number, tuning?: ScoreTuning): number {
  if (tuning !== 'aeu') return alter;
  if (alter === 1) return komaToAlter(4);
  if (alter === -1) return komaToAlter(-5);
  return alter;
}
