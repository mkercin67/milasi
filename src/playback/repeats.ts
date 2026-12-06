// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Linear playback scheduling and repeat expansion for ScoreForge.
 *
 * Implements Section A of Milestone 6d: expandRepeats linearizes measures
 * taking into account repeat start/end barlines, 1st / 2nd volta endings and (M23) the jumps D.C. and D.S. with
 * their Fine, coda and segno marks.
 */

import { JumpType, MeasureDef, Score } from '../core/model';

export interface ExpandedMeasureEntry {
  id: string;
  measureIndex: number;
  measureDef: MeasureDef;
  pass: number;
}

/**
 * Linearizes a Score's measures for playback, expanding repeats and voltas.
 *
 * @param score - The score to linearize.
 * @returns Array of expanded measure entries in chronological playback order.
 */
export function expandRepeats(score: Score): ExpandedMeasureEntry[] {
  const result: ExpandedMeasureEntry[] = [];
  const measures = score.measures;
  if (!measures || measures.length === 0) {
    return result;
  }

  let i = 0;
  let currentRepeatStart = 0;
  let pass = 1;
  const maxIterations = measures.length * 6; // Safety against infinite loops
  // Jumps (M23): D.C. goes back to the first measure, D.S. to the first segno. After the jump repeat signs are not taken
  // again and first endings are left out; "al Fine" stops at the Fine, "al Coda" leaves at To Coda for the coda sign,
  // a plain D.C. / D.S. ends with the measure that carries it.
  let jumped: JumpType | null = null;
  const segnoIndex = measures.findIndex((m) => m.navigation?.segno);
  const codaIndex = measures.findIndex((m) => m.navigation?.coda);
  let iterations = 0;

  while (i < measures.length && iterations++ < maxIterations) {
    const m = measures[i];

    // Check if this measure marks the start of a repeated section
    if (m.repeatStart && !jumped) {
      currentRepeatStart = i;
    }

    // After a jump only the last ending is played
    if (jumped && m.volta?.number === 1) {
      i++;
      continue;
    }

    // Handle voltas based on current pass
    if (m.volta && !jumped) {
      if (pass === 1 && m.volta.number === 2) {
        // Skip volta 2 during pass 1
        i++;
        continue;
      }
      if (pass === 2 && m.volta.number === 1) {
        // Skip volta 1 during pass 2
        i++;
        continue;
      }
    }

    // Emit this measure for playback
    result.push({
      id: m.id,
      measureIndex: i,
      measureDef: m,
      pass,
    });

    if (jumped) {
      const nav = m.navigation;
      if (nav?.fine && jumped.endsWith('AlFine')) break;
      if (nav?.toCoda && jumped.endsWith('AlCoda') && codaIndex >= 0 && codaIndex !== i) {
        i = codaIndex;
        continue;
      }
      if (nav?.jump) break;
      i++;
      continue;
    }

    // Check if this measure marks the end of a repeated section
    if (m.repeatEnd) {
      if (pass === 1) {
        // Jump back to repeat start for second pass
        i = currentRepeatStart;
        pass = 2;
        continue;
      } else {
        // Already repeated pass 2, reset pass to 1 for subsequent sections
        pass = 1;
        currentRepeatStart = i + 1;
      }
    } else if (pass === 2 && m.volta?.number === 2) {
      // Finished pass 2 after playing volta 2 (only if next measure is not also part of volta 2)
      const nextM = measures[i + 1];
      if (!nextM || nextM.volta?.number !== 2) {
        pass = 1;
        currentRepeatStart = i + 1;
      }
    }

    // The jump of this measure, after its repeat (if it has one) has been played
    if (m.navigation?.jump) {
      jumped = m.navigation.jump;
      i = jumped.startsWith('ds') && segnoIndex >= 0 ? segnoIndex : 0;
      continue;
    }

    i++;
  }

  return result;
}
