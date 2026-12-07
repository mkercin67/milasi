// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * One-line percussion staves (M24): every note of such a staff sits on its single line. The layout works on a copy of the
 * score in which the notes of those staves are moved to the middle-line pitch (a chord keeps its first pitch, accidentals
 * go); the score itself keeps the pitches, which a drum part does not use and a pitched percussion part still plays.
 */
import { produce } from 'immer';
import { clefMiddleLinePitch, isOneLineStaff } from '../core/clef';
import type { Pitch, ScoreEvent, Score } from '../core/model';
import { allStaves } from '../core/staffLookup';

/** The score as the layout draws it: notes of one-line staves on their line. The same object when there is none. */
export function applyOneLineStaves(score: Score): Score {
  if (!allStaves(score).some(isOneLineStaff)) return score;
  return produce(score, (draft) => {
    for (const part of draft.parts) {
      for (const staff of part.staves) {
        if (!isOneLineStaff(staff)) continue;
        const mid = clefMiddleLinePitch(staff.clef);
        const onLine = (p: Pitch): Pitch => ({ ...p, step: mid.step, octave: mid.octave, alter: 0 });
        for (const sm of Object.values(staff.measures)) {
          for (const v of sm.voices) {
            for (const ev of v.events as ScoreEvent[]) {
              if (ev.kind !== 'note') continue;
              ev.pitches = ev.pitches.slice(0, 1).map(onLine);
              if (ev.graces) ev.graces = ev.graces.map((g) => ({ ...g, pitch: onLine(g.pitch) }));
              delete ev.showAccidental;
            }
          }
        }
      }
    }
  });
}
