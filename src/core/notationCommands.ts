// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Notation commands: ties, accidentals, dynamics, articulations, slurs, lyrics, and auto-solfege.
 */

import { produce } from 'immer';
import {
  FermataPlacement,
  Finger,
  GraceNote,
  HairpinType,
  BowingType,
  Id,
  isValidLyricVerse,
  MAX_GRACE_NOTES,
  NoteEvent,
  OrnamentType,
  PEDAL_STYLES,
  PedalStyle,
  Pitch,
  PhraseMark,
  Score,
  Staff,
  ScoreEvent,
  TextMark,
} from './model';
import { Command } from './commandTypes';
import { newId } from './factory';
import { isValidFinger, parseChordSymbol } from './chordSymbol';
import { parseFiguredBass } from './figuredBass';
import { normalizeTextMarks } from './textMarks';
import { writtenKeySig } from './transposition';
import { eventsInRange, findEventContext, Selection, timedStaffEvents } from './selection';

export function toggleTie(eventId: string, pitchIndex: number = 0): Command {
  return {
    name: 'Toggle Tie',
    apply(score: Score): Score {
      let foundStaffId: string | null = null;
      let foundVoiceIndex = 0;
      let startMIdx = -1;
      let startEvIdx = -1;
      let sourceNote: NoteEvent | null = null;

      for (const part of score.parts) {
        for (const staff of part.staves) {
          for (let mIdx = 0; mIdx < score.measures.length; mIdx++) {
            const mDef = score.measures[mIdx];
            const sm = staff.measures[mDef.id];
            if (!sm) continue;
            for (const v of sm.voices) {
              const idx = v.events.findIndex((e) => e.id === eventId);
              if (idx !== -1) {
                foundStaffId = staff.id;
                foundVoiceIndex = v.voiceIndex;
                startMIdx = mIdx;
                startEvIdx = idx;
                const ev = v.events[idx];
                if (ev.kind === 'note') sourceNote = ev;
                break;
              }
            }
          }
        }
      }

      if (!sourceNote || !sourceNote.pitches[pitchIndex]) {
        throw new Error('No matching next note to tie to');
      }

      const pitchToMatch = sourceNote.pitches[pitchIndex];

      let nextNote: NoteEvent | null = null;
      let searchDone = false;

      for (const part of score.parts) {
        for (const staff of part.staves) {
          if (staff.id !== foundStaffId) continue;
          for (let mIdx = startMIdx; mIdx < score.measures.length; mIdx++) {
            const mDef = score.measures[mIdx];
            const sm = staff.measures[mDef.id];
            if (!sm) continue;
            // Rule R3: voice identity is stable voiceIndex, never compare random voice IDs across measures
            const v = sm.voices.find((voice, idx) => (voice.voiceIndex ?? (idx + 1)) === foundVoiceIndex);
            if (!v) continue;
            const startI = mIdx === startMIdx ? startEvIdx + 1 : 0;
            for (let i = startI; i < v.events.length; i++) {
              const ev = v.events[i];
              if (ev.kind === 'note') {
                nextNote = ev;
                searchDone = true;
                break;
              }
            }
            if (searchDone) break;
          }
        }
      }

      if (!nextNote) {
        throw new Error('No matching next note to tie to');
      }

      const hasMatchingPitch = nextNote.pitches.some(
        (p) =>
          p.step === pitchToMatch.step &&
          p.octave === pitchToMatch.octave &&
          p.alter === pitchToMatch.alter
      );

      if (!hasMatchingPitch) {
        throw new Error('No matching next note to tie to');
      }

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
                    if (p) {
                      p.tiedToNext = !p.tiedToNext;
                      ev.tiedToNext = ev.pitches.some((pi) => pi.tiedToNext);
                    }
                    return;
                  }
                }
              }
            }
          }
        }
      });
    },
  };
}

/**
 * Modifies accidental alter by delta (-2..+2).
 */
export function setExplicitAccidental(eventId: string, delta: number, pitchIndex: number = 0): Command {
  return {
    name: 'Set Explicit Accidental',
    apply(score: Score): Score {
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
                    if (p) {
                      p.alter = Math.max(-2, Math.min(2, Math.round(p.alter + delta)));
                    }
                    return;
                  }
                }
              }
            }
          }
        }
      });
    },
  };
}

const SHARPS_ORDER: Pitch['step'][] = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
const FLATS_ORDER: Pitch['step'][] = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];

/**
 * Resets accidental to key signature default.
 */
export function resetAccidentalToKeySig(eventId: string, pitchIndex: number = 0): Command {
  return {
    name: 'Reset Accidental',
    apply(score: Score): Score {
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
                    if (p) {
                      const keySig = writtenKeySig(part, mDef);
                      let defaultAlter = 0;
                      if (keySig > 0 && SHARPS_ORDER.slice(0, keySig).includes(p.step)) {
                        defaultAlter = 1;
                      } else if (keySig < 0 && FLATS_ORDER.slice(0, Math.abs(keySig)).includes(p.step)) {
                        defaultAlter = -1;
                      }
                      p.alter = defaultAlter;
                    }
                    return;
                  }
                }
              }
            }
          }
        }
      });
    },
  };
}

function getTargetEventIds(score: Score, target: string | Selection): string[] {
  if (typeof target === 'string') return [target];
  if (target.kind === 'event') return [target.id];
  if (target.kind === 'range') return eventsInRange(score, target).map((e) => e.id);
  return [];
}

/**
 * Toggles the courtesy accidental of the target notes (M7c): prints the accidental of every pitch even
 * where the key and the bar do not require it. Removes it when every target note already has it.
 */
export function toggleShowAccidental(target: string | Selection): Command {
  return {
    name: 'Toggle Courtesy Accidental',
    apply(score: Score): Score {
      const ids = new Set(getTargetEventIds(score, target));
      if (ids.size === 0) return score;
      let allOn = true;
      let any = false;
      for (const part of score.parts) {
        for (const staff of part.staves) {
          for (const sm of Object.values(staff.measures)) {
            for (const v of sm.voices) {
              for (const ev of v.events) {
                if (ids.has(ev.id) && ev.kind === 'note') {
                  any = true;
                  if (!ev.showAccidental) allOn = false;
                }
              }
            }
          }
        }
      }
      if (!any) return score;
      return produce(score, (draft) => {
        for (const part of draft.parts) {
          for (const staff of part.staves) {
            for (const sm of Object.values(staff.measures)) {
              for (const v of sm.voices) {
                for (const ev of v.events) {
                  if (!ids.has(ev.id) || ev.kind !== 'note') continue;
                  if (allOn) delete ev.showAccidental;
                  else ev.showAccidental = true;
                }
              }
            }
          }
        }
      });
    },
  };
}

/** Sets or removes dynamic marking on a note or selection. */
export function setDynamic(target: string | Selection, dynamic: string | null): Command {
  return {
    name: dynamic ? `Set Dynamic ${dynamic}` : 'Clear Dynamic',
    apply(score: Score): Score {
      const targetIds = new Set(getTargetEventIds(score, target));
      if (targetIds.size === 0) return score;

      return produce(score, (draft) => {
        for (const part of draft.parts) {
          for (const staff of part.staves) {
            for (const mDef of draft.measures) {
              const sm = staff.measures[mDef.id];
              if (!sm) continue;
              for (const v of sm.voices) {
                for (const ev of v.events) {
                  if (targetIds.has(ev.id) && ev.kind === 'note') {
                    if (dynamic) {
                      ev.dynamic = dynamic;
                    } else {
                      delete ev.dynamic;
                    }
                  }
                }
              }
            }
          }
        }
      });
    },
  };
}

/** Toggles an articulation marking with conflict resolution (accent and marcato exclude each other). */
export function toggleArticulation(target: string | Selection, articulation: string): Command {
  return {
    name: `Toggle Articulation ${articulation}`,
    apply(score: Score): Score {
      const targetIds = new Set(getTargetEventIds(score, target));
      if (targetIds.size === 0) return score;

      return produce(score, (draft) => {
        for (const part of draft.parts) {
          for (const staff of part.staves) {
            for (const mDef of draft.measures) {
              const sm = staff.measures[mDef.id];
              if (!sm) continue;
              for (const v of sm.voices) {
                for (const ev of v.events) {
                  if (targetIds.has(ev.id) && ev.kind === 'note') {
                    if (!ev.articulations) ev.articulations = [];
                    const idx = ev.articulations.indexOf(articulation);
                    if (idx >= 0) {
                      ev.articulations.splice(idx, 1);
                    } else {
                      // Conflict resolution: accent and marcato exclude each other
                      if (articulation === 'accent') {
                        ev.articulations = ev.articulations.filter((a) => a !== 'marcato');
                      } else if (articulation === 'marcato') {
                        ev.articulations = ev.articulations.filter((a) => a !== 'accent');
                      }
                      ev.articulations.push(articulation);
                    }
                  }
                }
              }
            }
          }
        }
      });
    },
  };
}

/** Toggles a slur over the range selection on a staff. */
export function toggleSlur(selection: Selection): Command {
  return {
    name: 'Toggle Slur',
    apply(score: Score): Score {
      if (selection.kind !== 'range') return score;
      const staffId = selection.staffId;
      const targetEvents = eventsInRange(score, selection);
      if (targetEvents.length < 2) return score;

      const firstId = targetEvents[0].id;
      const lastId = targetEvents[targetEvents.length - 1].id;

      return produce(score, (draft) => {
        for (const part of draft.parts) {
          for (const staff of part.staves) {
            if (staff.id === staffId) {
              if (!staff.slurs) staff.slurs = [];
              const existingIdx = staff.slurs.findIndex(
                (s) =>
                  (s.startEventId === firstId && s.endEventId === lastId) ||
                  (s.startEventId === lastId && s.endEventId === firstId)
              );
              if (existingIdx >= 0) {
                staff.slurs.splice(existingIdx, 1);
              } else {
                staff.slurs.push({
                  id: newId(),
                  startEventId: firstId,
                  endEventId: lastId,
                });
              }
              return;
            }
          }
        }
      });
    },
  };
}

/**
 * Toggles a hairpin over the range selection (M7c-2c): none -> this type; same type again removes it;
 * the other type switches it. Needs a range of at least two events.
 */
export function toggleHairpin(selection: Selection, type: HairpinType): Command {
  return {
    name: type === 'crescendo' ? 'Toggle Crescendo' : 'Toggle Diminuendo',
    apply(score: Score): Score {
      if (selection.kind !== 'range') return score;
      const targetEvents = eventsInRange(score, selection);
      if (targetEvents.length < 2) return score;
      const firstId = targetEvents[0].id;
      const lastId = targetEvents[targetEvents.length - 1].id;

      return produce(score, (draft) => {
        for (const part of draft.parts) {
          for (const staff of part.staves) {
            if (staff.id !== selection.staffId) continue;
            if (!staff.hairpins) staff.hairpins = [];
            const existing = staff.hairpins.findIndex((h) => h.startEventId === firstId && h.endEventId === lastId);
            if (existing >= 0) {
              if (staff.hairpins[existing].type === type) staff.hairpins.splice(existing, 1);
              else staff.hairpins[existing].type = type;
            } else {
              staff.hairpins.push({ id: newId(), type, startEventId: firstId, endEventId: lastId });
            }
            if (staff.hairpins.length === 0) delete staff.hairpins;
            return;
          }
        }
      });
    },
  };
}

/** Next state of the fermata cycle: none, above, below, none. */
function nextFermata(current: FermataPlacement | undefined): FermataPlacement | undefined {
  if (current === undefined) return 'above';
  if (current === 'above') return 'below';
  return undefined;
}

/**
 * Cycles the fermata of the selected notes and rests: none, above, below, none (M7c-2).
 * The next state is taken from the first selected event, so a mixed selection ends up uniform.
 */
export function cycleFermata(target: string | Selection): Command {
  return {
    name: 'Cycle Fermata',
    apply(score: Score): Score {
      const targetIds = getTargetEventIds(score, target);
      if (targetIds.length === 0) return score;
      const idSet = new Set(targetIds);

      let next: FermataPlacement | undefined;
      let decided = false;
      for (const part of score.parts) {
        for (const staff of part.staves) {
          for (const sm of Object.values(staff.measures)) {
            for (const v of sm.voices) {
              for (const ev of v.events) {
                if (!decided && idSet.has(ev.id)) {
                  next = nextFermata(ev.fermata);
                  decided = true;
                }
              }
            }
          }
        }
      }
      if (!decided) return score;

      return produce(score, (draft) => {
        for (const part of draft.parts) {
          for (const staff of part.staves) {
            for (const sm of Object.values(staff.measures)) {
              for (const v of sm.voices) {
                for (const ev of v.events) {
                  if (!idSet.has(ev.id)) continue;
                  if (next) ev.fermata = next;
                  else delete ev.fermata;
                }
              }
            }
          }
        }
      });
    },
  };
}

/** Finds a note event by id in the draft or the score and returns it (undefined for rests and unknown ids). */
function findNote<T extends Score>(score: T, eventId: string): NoteEvent | undefined {
  for (const part of score.parts) {
    for (const staff of part.staves) {
      for (const sm of Object.values(staff.measures)) {
        for (const v of sm.voices) {
          for (const ev of v.events) {
            if (ev.id === eventId) return ev.kind === 'note' ? ev : undefined;
          }
        }
      }
    }
  }
  return undefined;
}

/**
 * Adds a grace note before the main note (M7c-3b), at the end of its grace list or at `index`.
 * Refuses (returns the score unchanged) on a rest, an unknown id, or when MAX_GRACE_NOTES is reached.
 */
export function addGraceNote(eventId: string, grace: GraceNote, index?: number): Command {
  return {
    name: 'Add Grace Note',
    apply(score: Score): Score {
      const note = findNote(score, eventId);
      if (!note || (note.graces?.length ?? 0) >= MAX_GRACE_NOTES) return score;
      return produce(score, (draft) => {
        const target = findNote(draft, eventId);
        if (!target) return;
        const list = target.graces ?? (target.graces = []);
        const at = index === undefined ? list.length : Math.max(0, Math.min(index, list.length));
        list.splice(at, 0, { kind: grace.kind, pitch: { ...grace.pitch }, baseType: grace.baseType });
      });
    },
  };
}

/** Removes the grace note at `index` (default: the last one) from the main note (M7c-3b). */
export function removeGraceNote(eventId: string, index?: number): Command {
  return {
    name: 'Remove Grace Note',
    apply(score: Score): Score {
      const note = findNote(score, eventId);
      const count = note?.graces?.length ?? 0;
      if (!note || count === 0) return score;
      const at = index === undefined ? count - 1 : index;
      if (at < 0 || at >= count) return score;
      return produce(score, (draft) => {
        const target = findNote(draft, eventId);
        if (!target?.graces) return;
        target.graces.splice(at, 1);
        if (target.graces.length === 0) delete target.graces;
      });
    },
  };
}

/** Replaces the pitch of the grace note at `index` (M7c-3b), for example to raise it by a semitone. */
export function setGracePitch(eventId: string, index: number, pitch: Pitch): Command {
  return {
    name: 'Set Grace Pitch',
    apply(score: Score): Score {
      const note = findNote(score, eventId);
      if (!note?.graces?.[index]) return score;
      return produce(score, (draft) => {
        const target = findNote(draft, eventId);
        if (target?.graces?.[index]) target.graces[index].pitch = { ...pitch };
      });
    },
  };
}

/** Removes all grace notes of the main note (M7c-3b). */
export function clearGraceNotes(eventId: string): Command {
  return {
    name: 'Clear Grace Notes',
    apply(score: Score): Score {
      if (!findNote(score, eventId)?.graces) return score;
      return produce(score, (draft) => {
        const target = findNote(draft, eventId);
        if (target) delete target.graces;
      });
    },
  };
}

/**
 * Sets an ornament on the selected notes (M7c-3). Applying the ornament that every selected note already
 * carries removes it; otherwise it is set (replacing a different one). Rests are skipped.
 */
export function toggleOrnament(target: string | Selection, ornament: OrnamentType): Command {
  return {
    name: `Toggle ${ornament}`,
    apply(score: Score): Score {
      const ids = new Set(getTargetEventIds(score, target));
      if (ids.size === 0) return score;
      let found = 0;
      let carrying = 0;
      for (const part of score.parts) {
        for (const staff of part.staves) {
          for (const sm of Object.values(staff.measures)) {
            for (const v of sm.voices) {
              for (const ev of v.events) {
                if (!ids.has(ev.id) || ev.kind !== 'note') continue;
                found++;
                if (ev.ornament === ornament) carrying++;
              }
            }
          }
        }
      }
      if (found === 0) return score;
      const remove = carrying === found;
      return produce(score, (draft) => {
        for (const part of draft.parts) {
          for (const staff of part.staves) {
            for (const sm of Object.values(staff.measures)) {
              for (const v of sm.voices) {
                for (const ev of v.events) {
                  if (!ids.has(ev.id) || ev.kind !== 'note') continue;
                  if (remove) delete ev.ornament;
                  else ev.ornament = ornament;
                }
              }
            }
          }
        }
      });
    },
  };
}

/**
 * Sets a breath mark or caesura after the selected events, or removes it when every selected
 * event already carries that mark (M7c-2).
 */
export function togglePhraseMark(target: string | Selection, mark: PhraseMark): Command {
  return {
    name: `Toggle ${mark}`,
    apply(score: Score): Score {
      const targetIds = getTargetEventIds(score, target);
      if (targetIds.length === 0) return score;
      const idSet = new Set(targetIds);

      let found = 0;
      let carrying = 0;
      for (const part of score.parts) {
        for (const staff of part.staves) {
          for (const sm of Object.values(staff.measures)) {
            for (const v of sm.voices) {
              for (const ev of v.events) {
                if (!idSet.has(ev.id)) continue;
                found++;
                if (ev.phraseMark === mark) carrying++;
              }
            }
          }
        }
      }
      if (found === 0) return score;
      const remove = carrying === found;

      return produce(score, (draft) => {
        for (const part of draft.parts) {
          for (const staff of part.staves) {
            for (const sm of Object.values(staff.measures)) {
              for (const v of sm.voices) {
                for (const ev of v.events) {
                  if (!idSet.has(ev.id)) continue;
                  if (remove) delete ev.phraseMark;
                  else ev.phraseMark = mark;
                }
              }
            }
          }
        }
      });
    },
  };
}

/** Clears all dynamics, articulations, and slurs originating on the selection. */
export function clearSelectionNotations(selection: Selection): Command {
  return {
    name: 'Clear Selection Notations',
    apply(score: Score): Score {
      const targetIds = new Set(getTargetEventIds(score, selection));
      if (targetIds.size === 0) return score;

      return produce(score, (draft) => {
        for (const part of draft.parts) {
          for (const staff of part.staves) {
            if (staff.slurs) {
              staff.slurs = staff.slurs.filter(
                (s) => !targetIds.has(s.startEventId) && !targetIds.has(s.endEventId)
              );
            }
            for (const mDef of draft.measures) {
              const sm = staff.measures[mDef.id];
              if (!sm) continue;
              for (const v of sm.voices) {
                for (const ev of v.events) {
                  if (targetIds.has(ev.id) && ev.kind === 'note') {
                    delete ev.dynamic;
                    ev.articulations = [];
                  }
                }
              }
            }
          }
        }
      });
    },
  };
}

/** Sets or clears a lyric syllable on a note event for a given verse. */
export function setLyrics(eventId: Id, text: string | undefined, verse: number = 1): Command {
  return {
    name: 'Set Lyrics',
    apply(score: Score): Score {
      if (!isValidLyricVerse(verse)) return score;
      return produce(score, (draft) => {
        for (const part of draft.parts) {
          for (const staff of part.staves) {
            for (const mDef of draft.measures) {
              const sm = staff.measures[mDef.id];
              if (!sm) continue;
              for (const v of sm.voices) {
                for (const ev of v.events) {
                  if (ev.id === eventId && ev.kind === 'note') {
                    if (text !== undefined && text.trim().length > 0) {
                      const trimmed = text.trim();
                      if (!ev.lyrics) {
                        ev.lyrics = [{ verse, text: trimmed }];
                      } else {
                        const existingIdx = ev.lyrics.findIndex((l) => l.verse === verse);
                        if (existingIdx >= 0) {
                          ev.lyrics[existingIdx].text = trimmed;
                        } else {
                          ev.lyrics.push({ verse, text: trimmed });
                        }
                      }
                    } else if (ev.lyrics) {
                      ev.lyrics = ev.lyrics.filter((l) => l.verse !== verse);
                      if (ev.lyrics.length === 0) {
                        delete ev.lyrics;
                      }
                    }
                    return;
                  }
                }
              }
            }
          }
        }
      });
    },
  };
}

/** Pastes whitespace-delimited syllables across consecutive non-tied notes starting at startEventId. */
export function pasteLyrics(startEventId: Id, text: string, _score?: Score, verse: number = 1): Command {
  const syllables = text.trim().split(/\s+/).filter(Boolean);
  return {
    name: 'Paste Lyrics',
    apply(currentScore: Score): Score {
      if (!isValidLyricVerse(verse)) return currentScore;
      return produce(currentScore, (draft) => {
        if (syllables.length === 0) return;

        // Collect all eligible notes in sequential order
        const eligibleNotes: NoteEvent[] = [];
        let startCollecting = false;

        for (const part of draft.parts) {
          for (const staff of part.staves) {
            let prevTied = false;
            for (const mDef of draft.measures) {
              const sm = staff.measures[mDef.id];
              if (!sm) continue;
              for (const v of sm.voices) {
                for (const ev of v.events) {
                  const isSecondTied = prevTied;
                  if (ev.kind === 'note') {
                    prevTied = Boolean(ev.tiedToNext || ev.pitches.some((p) => p.tiedToNext));
                    if (!startCollecting) {
                      if (ev.id === startEventId) {
                        startCollecting = true;
                      }
                    }
                    if (startCollecting && !isSecondTied) {
                      eligibleNotes.push(ev);
                    }
                  } else {
                    prevTied = false;
                  }
                }
              }
            }
          }
        }

        for (let i = 0; i < syllables.length && i < eligibleNotes.length; i++) {
          const note = eligibleNotes[i];
          const syllText = syllables[i];
          if (!note.lyrics) {
            note.lyrics = [{ verse, text: syllText }];
          } else {
            const existingIdx = note.lyrics.findIndex((l) => l.verse === verse);
            if (existingIdx >= 0) {
              note.lyrics[existingIdx].text = syllText;
            } else {
              note.lyrics.push({ verse, text: syllText });
            }
          }
        }
      });
    },
  };
}

/**
 * Removes all lyrics (every verse) from the selected notes, or from the whole score when the
 * selection is empty. Dynamics, articulations, ties and slurs are left alone.
 */
export function clearLyrics(selection: Selection): Command {
  return {
    name: 'Clear Lyrics',
    apply(score: Score): Score {
      const wholeScore = selection.kind === 'none';
      const targetIds = new Set(wholeScore ? [] : getTargetEventIds(score, selection));
      if (!wholeScore && targetIds.size === 0) return score;

      return produce(score, (draft) => {
        for (const part of draft.parts) {
          for (const staff of part.staves) {
            for (const mDef of draft.measures) {
              const sm = staff.measures[mDef.id];
              if (!sm) continue;
              for (const v of sm.voices) {
                for (const ev of v.events) {
                  if (ev.kind === 'note' && ev.lyrics && (wholeScore || targetIds.has(ev.id))) {
                    delete ev.lyrics;
                  }
                }
              }
            }
          }
        }
      });
    },
  };
}

const SOLFEGE_MAP: Record<string, string> = {
  C: 'Do',
  D: 'Re',
  E: 'Mi',
  F: 'Fa',
  G: 'Sol',
  A: 'La',
  B: 'Si',
};

/** Automatically assigns Turkish solfege syllables (Do, Re, Mi, Fa, Sol, La, Si) to notes based on pitch step. */
export function autoSolfege(targetMeasureIdOrScoreId?: Id): Command {
  return {
    name: 'Auto Solfege',
    apply(score: Score): Score {
      return produce(score, (draft) => {
        for (const part of draft.parts) {
          for (const staff of part.staves) {
            for (const mDef of draft.measures) {
              if (
                targetMeasureIdOrScoreId &&
                targetMeasureIdOrScoreId !== score.id &&
                mDef.id !== targetMeasureIdOrScoreId
              ) {
                continue;
              }
              const sm = staff.measures[mDef.id];
              if (!sm) continue;
              for (const v of sm.voices) {
                for (const ev of v.events) {
                  if (ev.kind === 'note' && ev.pitches.length > 0) {
                    const step = ev.pitches[0].step;
                    const syllable = SOLFEGE_MAP[step] ?? step;
                    ev.lyrics = [{ verse: 1, text: syllable }];
                  }
                }
              }
            }
          }
        }
      });
    },
  };
}

/** Applies `change` to every event of the score that has one of the given ids. */
function forEachTargetEvent(draft: Score, ids: ReadonlySet<string>, change: (ev: ScoreEvent) => void): void {
  for (const part of draft.parts) {
    for (const staff of part.staves) {
      for (const sm of Object.values(staff.measures)) {
        for (const v of sm.voices) {
          for (const ev of v.events) if (ids.has(ev.id)) change(ev);
        }
      }
    }
  }
}

/**
 * Sets the text marks of one note or rest (M10). The marks are cleaned (one line, at most 64 characters, at most four,
 * unknown style or placement read as expression and above); an empty result removes them.
 */
export function setTextMarks(eventId: Id, marks: ReadonlyArray<Partial<TextMark>>): Command {
  return {
    name: 'Set Text Marks',
    apply(score: Score): Score {
      const clean = normalizeTextMarks(marks);
      return produce(score, (draft) => {
        forEachTargetEvent(draft, new Set([eventId]), (ev) => {
          if (clean) ev.texts = clean.map((m) => ({ ...m }));
          else delete ev.texts;
        });
      });
    },
  };
}

/**
 * Sets the chord symbol of one note or rest (M12) from typed text: understood text becomes a structured symbol, other
 * text is kept as it is (cut at 24 characters); empty text or undefined removes the symbol.
 */
export function setChordSymbol(eventId: Id, text: string | undefined): Command {
  return {
    name: 'Set Chord Symbol',
    apply(score: Score): Score {
      const symbol = text === undefined ? undefined : parseChordSymbol(text);
      return produce(score, (draft) => {
        forEachTargetEvent(draft, new Set([eventId]), (ev) => {
          if (symbol) ev.chordSymbol = structuredClone(symbol);
          else delete ev.chordSymbol;
        });
      });
    },
  };
}

/**
 * Sets (or with undefined removes) the finger number of one tone of a note (M12). A rest, a missing tone or a number
 * outside 0 to 5 leaves the score as it is.
 */
export function setFingering(eventId: Id, pitchIndex: number, finger: Finger | undefined): Command {
  return {
    name: 'Set Fingering',
    apply(score: Score): Score {
      if (finger !== undefined && !isValidFinger(finger)) return score;
      return produce(score, (draft) => {
        forEachTargetEvent(draft, new Set([eventId]), (ev) => {
          if (ev.kind !== 'note') return;
          const p = ev.pitches[pitchIndex];
          if (!p) return;
          if (finger === undefined) delete p.fingering;
          else p.fingering = finger;
        });
      });
    },
  };
}

/**
 * Sets the finger numbers of all tones of one note at once (M12-3), so the fingering dialog is one undo step.
 * `fingers[i]` belongs to `pitches[i]`; undefined removes it; a value outside 0 to 5 is left out.
 */
export function setFingerings(eventId: Id, fingers: ReadonlyArray<Finger | undefined>): Command {
  return {
    name: 'Set Fingerings',
    apply(score: Score): Score {
      return produce(score, (draft) => {
        forEachTargetEvent(draft, new Set([eventId]), (ev) => {
          if (ev.kind !== 'note') return;
          ev.pitches.forEach((p, i) => {
            const f = fingers[i];
            if (f !== undefined && isValidFinger(f)) p.fingering = f;
            else delete p.fingering;
          });
        });
      });
    },
  };
}

/**
 * Toggles a down-bow or up-bow sign on the target notes (M10): when every target note already has this sign it is
 * removed, otherwise every target note gets it (replacing the other direction). Rests are ignored.
 */
export function toggleBowing(target: string | Selection, bowing: BowingType): Command {
  return {
    name: `Toggle Bowing ${bowing}`,
    apply(score: Score): Score {
      const ids = new Set(getTargetEventIds(score, target));
      if (ids.size === 0) return score;
      let notes = 0;
      let withSign = 0;
      forEachTargetEvent(score, ids, (ev) => {
        if (ev.kind !== 'note') return;
        notes++;
        if (ev.bowing === bowing) withSign++;
      });
      if (notes === 0) return score;
      const remove = withSign === notes;
      return produce(score, (draft) => {
        forEachTargetEvent(draft, ids, (ev) => {
          if (ev.kind !== 'note') return;
          if (remove) delete ev.bowing;
          else ev.bowing = bowing;
        });
      });
    },
  };
}

/**
 * Sets the figured bass of one note or rest (M14) from typed text ("6 4", "#6"). Text with no figure in it leaves the
 * score as it is; empty text or undefined removes the figures. Figures past the fourth are not kept.
 */
export function setFiguredBass(eventId: Id, text: string | undefined): Command {
  return {
    name: 'Set Figured Bass',
    apply(score: Score): Score {
      const clear = text === undefined || text.trim() === '';
      const parsed = clear ? undefined : parseFiguredBass(text).figuredBass;
      if (!clear && !parsed) return score;
      return produce(score, (draft) => {
        forEachTargetEvent(draft, new Set([eventId]), (ev) => {
          if (parsed) ev.figuredBass = structuredClone(parsed);
          else delete ev.figuredBass;
        });
      });
    },
  };
}

/** The events of a staff in the order they sound, voice by voice within each measure; undefined when no such staff. */
function staffEventOrder(score: Score, staffId: Id): Map<Id, number> | undefined {
  for (const part of score.parts) {
    for (const staff of part.staves) {
      if (staff.id !== staffId) continue;
      const order = new Map<Id, number>();
      let n = 0;
      for (const mDef of score.measures) {
        const sm = staff.measures[mDef.id];
        if (!sm) continue;
        for (const v of sm.voices) for (const ev of v.events) order.set(ev.id, n++);
      }
      return order;
    }
  }
  return undefined;
}

/**
 * Puts a piano pedal on a staff from one event to another (M14). A missing staff or event, or an end before the start,
 * leaves the score as it is; the same range again only sets its style.
 */
export function addPedal(staffId: Id, startEventId: Id, endEventId: Id, style: PedalStyle = 'text'): Command {
  return {
    name: 'Add Pedal',
    apply(score: Score): Score {
      if (!PEDAL_STYLES.includes(style)) return score;
      const order = staffEventOrder(score, staffId);
      const a = order?.get(startEventId);
      const b = order?.get(endEventId);
      if (a === undefined || b === undefined || a > b) return score;
      return produce(score, (draft) => {
        for (const part of draft.parts) {
          for (const staff of part.staves) {
            if (staff.id !== staffId) continue;
            if (!staff.pedals) staff.pedals = [];
            const same = staff.pedals.find((p) => p.startEventId === startEventId && p.endEventId === endEventId);
            if (same) {
              if (style === 'text') delete same.style;
              else same.style = style;
            } else {
              staff.pedals.push(style === 'text' ? { id: newId(), startEventId, endEventId } : { id: newId(), startEventId, endEventId, style });
            }
            return;
          }
        }
      });
    },
  };
}

/** Removes a pedal (M14); an unknown id leaves the score as it is. */
export function removePedal(pedalId: Id): Command {
  return {
    name: 'Remove Pedal',
    apply(score: Score): Score {
      return produce(score, (draft) => {
        for (const part of draft.parts) {
          for (const staff of part.staves) {
            if (!staff.pedals) continue;
            const i = staff.pedals.findIndex((p) => p.id === pedalId);
            if (i < 0) continue;
            staff.pedals.splice(i, 1);
            if (staff.pedals.length === 0) delete staff.pedals;
            return;
          }
        }
      });
    },
  };
}

/** Changes how a pedal is drawn (M14); an unknown id or style leaves the score as it is. */
export function setPedalStyle(pedalId: Id, style: PedalStyle): Command {
  return {
    name: 'Set Pedal Style',
    apply(score: Score): Score {
      if (!PEDAL_STYLES.includes(style)) return score;
      return produce(score, (draft) => {
        for (const part of draft.parts) {
          for (const staff of part.staves) {
            const p = staff.pedals?.find((x) => x.id === pedalId);
            if (!p) continue;
            if (style === 'text') delete p.style;
            else p.style = style;
            return;
          }
        }
      });
    },
  };
}

/**
 * The staff a pedal for this selection lives on (the lower staff of the part) and the time span of the selection, or
 * undefined when nothing usable is selected.
 */
function pedalSpanOf(score: Score, selection: Selection): { target: Staff; from: number; to: number } | undefined {
  let sourceStaffId: Id | undefined;
  let selectedIds: Id[] = [];
  if (selection.kind === 'range') {
    sourceStaffId = selection.staffId;
    selectedIds = eventsInRange(score, selection).map((e) => e.id);
  } else if (selection.kind === 'event') {
    sourceStaffId = findEventContext(score, selection.id)?.staffId;
    selectedIds = [selection.id];
  }
  if (!sourceStaffId || selectedIds.length === 0) return undefined;
  const part = score.parts.find((p) => p.staves.some((st) => st.id === sourceStaffId));
  if (!part) return undefined;
  const source = timedStaffEvents(score, sourceStaffId).filter((t) => selectedIds.includes(t.event.id));
  if (source.length === 0) return undefined;
  return { target: part.staves[part.staves.length - 1], from: Math.min(...source.map((t) => t.startTick)), to: Math.max(...source.map((t) => t.endTick)) };
}

/**
 * Toggles a pedal for the selection (M14-3): a range of events, or one event. The pedal goes on the lower staff of the
 * part (the piano convention), over the events of that staff that start inside the time span of the selection. The
 * same span again removes the pedal. Nothing selected, or no event of the lower staff inside the span: the score is
 * left as it is.
 */
export function togglePedal(selection: Selection, style: PedalStyle = 'text'): Command {
  return {
    name: 'Toggle Pedal',
    apply(score: Score): Score {
      const span = pedalSpanOf(score, selection);
      if (!span) return score;
      const { target, from, to } = span;
      const inside = timedStaffEvents(score, target.id)
        .filter((t) => t.startTick >= from && t.startTick < to)
        .sort((a, b) => a.startTick - b.startTick || a.voiceIndex - b.voiceIndex);
      if (inside.length === 0) return score;
      const startId = inside[0].event.id;
      const endId = inside[inside.length - 1].event.id;

      const existing = target.pedals?.find((p) => p.startEventId === startId && p.endEventId === endId);
      if (existing) return removePedal(existing.id).apply(score);
      return addPedal(target.id, startId, endId, style).apply(score);
    },
  };
}

/**
 * Changes the style of the pedals that touch the selection (M14b), in one step. A pedal touches the selection when its
 * events overlap the time span of the selection. Nothing selected, or no pedal there: the score is left as it is.
 */
export function setPedalStyleInSelection(selection: Selection, style: PedalStyle): Command {
  return {
    name: 'Set Pedal Style',
    apply(score: Score): Score {
      if (!PEDAL_STYLES.includes(style)) return score;
      const span = pedalSpanOf(score, selection);
      if (!span) return score;
      const timed = timedStaffEvents(score, span.target.id);
      const at = new Map(timed.map((t) => [t.event.id, t] as const));
      const touching = (span.target.pedals ?? []).filter((p) => {
        const a = at.get(p.startEventId);
        const b = at.get(p.endEventId);
        return a !== undefined && b !== undefined && a.startTick < span.to && b.endTick > span.from && (p.style ?? 'text') !== style;
      });
      if (touching.length === 0) return score;
      const ids = new Set(touching.map((p) => p.id));
      return produce(score, (draft) => {
        for (const part of draft.parts) {
          for (const staff of part.staves) {
            if (staff.id !== span.target.id) continue;
            for (const p of staff.pedals ?? []) {
              if (!ids.has(p.id)) continue;
              if (style === 'text') delete p.style;
              else p.style = style;
            }
          }
        }
      });
    },
  };
}
