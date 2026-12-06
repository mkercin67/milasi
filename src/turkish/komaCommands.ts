// SPDX-License-Identifier: GPL-3.0-or-later
/** Commands that give a note one of the koma signs, or move its sign one step up or down (M15-2). */
import { produce } from 'immer';
import type { Command } from '../core/commandTypes';
import type { Pitch, Score } from '../core/model';
import { stepAlter, type SignSet } from './koma';

function editPitch(score: Score, eventId: string, pitchIndex: number, change: (p: Pitch) => void): Score {
  return produce(score, (draft) => {
    for (const part of draft.parts) {
      for (const staff of part.staves) {
        for (const mDef of draft.measures) {
          const sm = staff.measures[mDef.id];
          if (!sm) continue;
          for (const v of sm.voices) {
            for (const ev of v.events) {
              if (ev.id === eventId && ev.kind === 'note') {
                const p = ev.pitches[pitchIndex];
                if (p) change(p);
                return;
              }
            }
          }
        }
      }
    }
  });
}

/** Sets the alteration (in semitones, for example from `komaToAlter`) of one pitch of a note. */
export function setPitchAlter(eventId: string, alter: number, pitchIndex: number = 0): Command {
  return {
    name: 'Set Koma Accidental',
    apply: (score) => editPitch(score, eventId, pitchIndex, (p) => (p.alter = alter)),
  };
}

/** Moves the alteration of a pitch to the next sign above (1) or below (-1), Western signs included. */
export function stepPitchAlter(eventId: string, direction: 1 | -1, pitchIndex: number = 0, set: SignSet = 'aeu'): Command {
  return {
    name: 'Step Koma Accidental',
    apply: (score) => editPitch(score, eventId, pitchIndex, (p) => (p.alter = stepAlter(p.alter, direction, set))),
  };
}
