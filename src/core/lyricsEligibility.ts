// SPDX-License-Identifier: GPL-3.0-or-later
/** Shared note-collecting logic for bulk lyrics paste (M32-5). */

import { Id, NoteEvent, Score } from './model';

/**
 * The notes a bulk lyrics paste can fill, starting at startEventId: only the single staff that
 * holds that note, in score order from there on, skipping the second note of a tie (so one
 * syllable can cover a tied group). Never crosses into another staff or part, even when that
 * staff runs out of notes before the pasted text does. Returns an empty array if startEventId is
 * not a note event anywhere in the score.
 */
export function collectLyricsPasteTargets(score: Score, startEventId: Id): NoteEvent[] {
  for (const part of score.parts) {
    for (const staff of part.staves) {
      const notes: NoteEvent[] = [];
      let started = false;
      let prevTied = false;
      for (const mDef of score.measures) {
        const sm = staff.measures[mDef.id];
        if (!sm) continue;
        for (const v of sm.voices) {
          for (const ev of v.events) {
            const isSecondTied = prevTied;
            if (ev.kind === 'note') {
              prevTied = Boolean(ev.tiedToNext || ev.pitches.some((p) => p.tiedToNext));
              if (!started && ev.id === startEventId) {
                started = true;
              }
              if (started && !isSecondTied) {
                notes.push(ev);
              }
            } else {
              prevTied = false;
            }
          }
        }
      }
      if (started) return notes;
    }
  }
  return [];
}
