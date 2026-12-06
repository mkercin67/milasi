// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Arpeggio signs, glissando lines and trill extension lines (M22). See docs/design/m22-line-marks.md.
 *
 * - Arpeggio: a flag on a chord (two or more pitches). Pressing the same type again removes it, another type replaces it.
 * - Glissando: a flag on a note; the line runs to the next note of the same voice.
 * - Trill line: a span like a hairpin over a range of events; adding it also puts the trill sign on the first note.
 */
import { produce } from 'immer';
import { Command } from './commandTypes';
import { newId } from './factory';
import { ArpeggioType, GlissandoType, NoteEvent, Score } from './model';
import { eventsInRange, Selection } from './selection';

function targetIds(score: Score, target: string | Selection): Set<string> {
  if (typeof target === 'string') return new Set([target]);
  if (target.kind === 'event') return new Set([target.id]);
  if (target.kind === 'range') return new Set(eventsInRange(score, target).map((e) => e.id));
  return new Set();
}

function forEachNote(score: Score, ids: Set<string>, fn: (ev: NoteEvent) => void): void {
  for (const part of score.parts) {
    for (const staff of part.staves) {
      for (const sm of Object.values(staff.measures)) {
        for (const v of sm.voices) {
          for (const ev of v.events) if (ids.has(ev.id) && ev.kind === 'note') fn(ev);
        }
      }
    }
  }
}

/** Adds, replaces or removes the arpeggio sign of the selected chords (notes with fewer than two pitches are skipped). */
export function toggleArpeggio(target: string | Selection, type: ArpeggioType): Command {
  return {
    name: `Toggle Arpeggio ${type}`,
    apply(score: Score): Score {
      const ids = targetIds(score, target);
      let found = 0;
      let carrying = 0;
      forEachNote(score, ids, (ev) => {
        if (ev.pitches.length < 2) return;
        found++;
        if (ev.arpeggio === type) carrying++;
      });
      if (found === 0) return score;
      const remove = carrying === found;
      return produce(score, (draft) => {
        forEachNote(draft, ids, (ev) => {
          if (ev.pitches.length < 2) return;
          if (remove) delete ev.arpeggio;
          else ev.arpeggio = type;
        });
      });
    },
  };
}

/** Adds, replaces or removes the glissando line that leaves the selected notes. */
export function toggleGlissando(target: string | Selection, type: GlissandoType): Command {
  return {
    name: `Toggle Glissando ${type}`,
    apply(score: Score): Score {
      const ids = targetIds(score, target);
      let found = 0;
      let carrying = 0;
      forEachNote(score, ids, (ev) => {
        found++;
        if (ev.glissando === type) carrying++;
      });
      if (found === 0) return score;
      const remove = carrying === found;
      return produce(score, (draft) => {
        forEachNote(draft, ids, (ev) => {
          if (remove) delete ev.glissando;
          else ev.glissando = type;
        });
      });
    },
  };
}

/** Adds a trill extension line over the selected range (the first event must be a note; it gets the trill sign), or removes it. */
export function toggleTrillLine(selection: Selection): Command {
  return {
    name: 'Toggle Trill Line',
    apply(score: Score): Score {
      if (selection.kind !== 'range') return score;
      const events = eventsInRange(score, selection);
      if (events.length < 2 || events[0].kind !== 'note') return score;
      const firstId = events[0].id;
      const lastId = events[events.length - 1].id;
      return produce(score, (draft) => {
        for (const part of draft.parts) {
          for (const staff of part.staves) {
            if (staff.id !== selection.staffId) continue;
            if (!staff.trillLines) staff.trillLines = [];
            const existing = staff.trillLines.findIndex((t) => t.startEventId === firstId && t.endEventId === lastId);
            if (existing >= 0) staff.trillLines.splice(existing, 1);
            else {
              staff.trillLines.push({ id: newId(), startEventId: firstId, endEventId: lastId });
              forEachNote(draft, new Set([firstId]), (ev) => {
                ev.ornament = 'trill';
              });
            }
            if (staff.trillLines.length === 0) delete staff.trillLines;
            return;
          }
        }
      });
    },
  };
}
