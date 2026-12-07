// SPDX-License-Identifier: GPL-3.0-or-later
import { useCallback, useRef, useState } from 'react';
import { BaseDurationType, Pitch, PitchStep, Score } from '../../core/model';
import { EditorMode } from '../keymap';
import {
  advanceCursor,
  appendMeasure,
  cycleVoice,
  enterNote,
  enterRest,
  getLastNotePitchBeforeCursor,
  findNoteBeforeCursor,
  defaultCursor,
  fitDetail,
  chordPitchAbove,
  topPitch,
  moveCursor,
  moveCursorToAdjacentMeasure,
  moveCursorToMeasureBoundary,
  moveCursorToScoreBoundary,
  moveCursorToStaff as moveCursorToStaffCore,
  pitchFromLetter,
  planEnter,
  ScoreCursor,
  snapCursor,
  switchToVoice,
} from '../../core/input';
import { durationTicks, measureTicks } from '../../core/time';
import { newId } from '../../core/factory';
import { Command, changePitch } from '../../core/commands';
import { clefAtPosition } from '../../core/clef';
import { staffKeyAlters, staffKeySig } from '../../core/transposition';
import { findStaff, firstStaff } from '../../core/staffLookup';

/** Triplet entry: three notes in the time of two (M7c-2b). */
const TRIPLET = { actual: 3, normal: 2 } as const;
export type TupletRatio = { actual: number; normal: number };

export interface UseEditorInputParams {
  score: Score;
  initialCursor: ScoreCursor | null;
  executeCommand: (cmd: Command) => Score;
  triggerRejectedError: (msg: string) => void;
  setSelectedEventId: (id: string | null) => void;
}

export function useEditorInput({
  score,
  initialCursor,
  executeCommand,
  triggerRejectedError,
  setSelectedEventId,
}: UseEditorInputParams) {
  const [mode, setModeState] = useState<EditorMode>('select');
  const isInputMode = mode === 'input';

  const [activeDuration, setActiveDuration] = useState<BaseDurationType>('quarter');
  const [activeDots, setActiveDots] = useState<number>(0);
  const [isRestSelected, setIsRestSelected] = useState<boolean>(false);
  const [activeTriplet, setActiveTriplet] = useState<boolean>(false);
  const [tupletRatio, setTupletRatio] = useState<TupletRatio>(TRIPLET);
  const activeTuplet = activeTriplet ? tupletRatio : undefined;

  const [cursor, setCursor] = useState<ScoreCursor | null>(initialCursor);
  const cursorRef = useRef<ScoreCursor | null>(cursor);
  cursorRef.current = cursor;

  const lastEnteredPitchRef = useRef<Pitch | null>(null);

  const setMode = useCallback(
    (nextMode: EditorMode) => {
      setModeState(nextMode);
      if (nextMode === 'input') {
        setCursor((curr) => {
          if (curr) return curr;
          return defaultCursor(score);
        });
      }
    },
    [score]
  );

  const setIsInputMode = useCallback(
    (val: boolean) => {
      setMode(val ? 'input' : 'select');
    },
    [setMode]
  );

  const toggleInputMode = useCallback(() => {
    setModeState((prev) => {
      const next: EditorMode = prev === 'input' ? 'select' : 'input';
      if (next === 'input') {
        setCursor((curr) => {
          if (curr) return curr;
          return defaultCursor(score);
        });
      }
      return next;
    });
  }, [score]);

  const togglePositionMode = useCallback(() => {
    setModeState((prev) => (prev === 'position' ? 'select' : 'position'));
  }, []);

  const exitInputMode = useCallback(() => {
    setModeState('select');
  }, []);

  const toggleDot = useCallback(() => {
    setActiveDots((prev) => (prev > 0 ? 0 : 1));
  }, []);

  const toggleTriplet = useCallback(() => {
    setActiveTriplet((prev) => !prev);
  }, []);

  const toggleRestSelected = useCallback(() => {
    setIsRestSelected((prev) => !prev);
  }, []);

  const enterPitchAtCursor = useCallback(
    (letter: PitchStep, errorMsg: string, noCursorMsg?: string, onNoteEntered?: (p: Pitch) => void) => {
      if (mode !== 'input') return;
      if (!cursor) {
        triggerRejectedError(noCursorMsg ?? 'İmleç yok, bir ölçüye tıklayın');
        return;
      }

      const activeCursor = cursor;
      const mDef = score.measures.find((m) => m.id === activeCursor.measureId);
      if (!mDef) {
        triggerRejectedError(errorMsg);
        return;
      }

      const clef = clefAtPosition(score, activeCursor.staffId, activeCursor.measureId, activeCursor.tick);
      const keySig = staffKeySig(score, activeCursor.staffId, activeCursor.measureId);

      const refPitch =
        lastEnteredPitchRef.current ?? getLastNotePitchBeforeCursor(score, activeCursor);

      const pitch = pitchFromLetter(letter, refPitch, clef, keySig, staffKeyAlters(score, activeCursor.staffId, activeCursor.measureId));
      const eventId = newId();

      const plan = planEnter(score, activeCursor, {
        kind: 'note',
        baseType: activeDuration,
        dots: activeDots,
        tuplet: activeTuplet,
        pitch,
        eventId,
      });

      if (!plan.ok) {
        triggerRejectedError(errorMsg + fitDetail(score, activeCursor, activeDuration, activeDots));
        return;
      }

      onNoteEntered?.(pitch);

      const duration = durationTicks(activeDuration, activeDots, activeTuplet);
      const mIdx = score.measures.findIndex((m) => m.id === activeCursor.measureId);
      const mLength = measureTicks(mDef.timeSig);
      const isLastMeasure = mIdx === score.measures.length - 1;
      const willFinishMeasure = activeCursor.tick + duration >= mLength;

      if (isLastMeasure && willFinishMeasure) {
        executeCommand(appendMeasure());
      }

      const nextScore = executeCommand(
        enterNote(activeCursor, {
          baseType: activeDuration,
          dots: activeDots,
          tuplet: activeTuplet,
          pitch,
          eventId,
        })
      );

      setSelectedEventId(eventId);
      lastEnteredPitchRef.current = pitch;

      const nextCursor = advanceCursor(nextScore, activeCursor, duration);
      setCursor(nextCursor);
    },
    [mode, cursor, score, activeDuration, activeDots, activeTuplet, triggerRejectedError, executeCommand, setSelectedEventId]
  );

  /** Shift+letter: adds a pitch above the top pitch of the note just before the cursor (chord entry). */
  const addChordPitchAtCursor = useCallback(
    (letter: PitchStep, errorMsg: string, noCursorMsg?: string, onNoteEntered?: (p: Pitch) => void) => {
      if (mode !== 'input') return;
      if (!cursor) {
        triggerRejectedError(noCursorMsg ?? 'İmleç yok, bir ölçüye tıklayın');
        return;
      }
      const target = findNoteBeforeCursor(score, cursor);
      const mDef = score.measures.find((m) => m.id === cursor.measureId);
      if (!target || !mDef) {
        triggerRejectedError(errorMsg);
        return;
      }
      const pitch = chordPitchAbove(topPitch(target.pitches), letter, staffKeySig(score, cursor.staffId, cursor.measureId), staffKeyAlters(score, cursor.staffId, cursor.measureId));
      onNoteEntered?.(pitch);
      executeCommand(changePitch(target.id, [...target.pitches, pitch]));
      setSelectedEventId(target.id);
    },
    [mode, cursor, score, triggerRejectedError, executeCommand, setSelectedEventId]
  );

  const enterPitchDirect = useCallback(
    (pitchOrChord: Pitch | readonly Pitch[], customCursor?: ScoreCursor, errorMsg = 'Nota ölçüye sığmıyor') => {
      // A MIDI keyboard chord (M28) is one note entry with several pitches, lowest first.
      const chord: readonly Pitch[] = Array.isArray(pitchOrChord) ? (pitchOrChord as readonly Pitch[]) : [pitchOrChord as Pitch];
      const pitch = chord[0];
      if (!pitch) return;
      if (mode !== 'input') return;
      const targetC = customCursor ?? cursor;
      if (!targetC) {
        triggerRejectedError('İmleç yok, bir ölçüye tıklayın');
        return;
      }

      // Mouse entry may point into a rest (grid slot of an empty measure): keep that tick.
      const activeCursor = snapCursor(score, targetC, { keepInsideRest: true });
      const mDef = score.measures.find((m) => m.id === activeCursor.measureId);
      if (!mDef) return;

      const eventId = newId();
      const plan = planEnter(score, activeCursor, {
        kind: 'note',
        baseType: activeDuration,
        dots: activeDots,
        tuplet: activeTuplet,
        pitch,
        eventId,
      });

      if (!plan.ok) {
        triggerRejectedError(errorMsg + fitDetail(score, activeCursor, activeDuration, activeDots));
        return;
      }

      const duration = durationTicks(activeDuration, activeDots, activeTuplet);
      const mIdx = score.measures.findIndex((m) => m.id === activeCursor.measureId);
      const mLength = measureTicks(mDef.timeSig);
      const isLastMeasure = mIdx === score.measures.length - 1;
      const willFinishMeasure = activeCursor.tick + duration >= mLength;

      if (isLastMeasure && willFinishMeasure) {
        executeCommand(appendMeasure());
      }

      const nextScore = executeCommand(
        enterNote(activeCursor, {
          baseType: activeDuration,
          dots: activeDots,
          tuplet: activeTuplet,
          pitch,
          eventId,
        })
      );

      if (chord.length > 1) executeCommand(changePitch(eventId, [...chord]));
      setSelectedEventId(eventId);
      lastEnteredPitchRef.current = chord[chord.length - 1];

      const nextCursor = advanceCursor(nextScore, activeCursor, duration);
      setCursor(nextCursor);
    },
    [mode, cursor, score, activeDuration, activeDots, activeTuplet, triggerRejectedError, executeCommand, setSelectedEventId]
  );

  const enterRestAtCursor = useCallback(
    (errorMsg: string, noCursorMsg?: string) => {
      if (mode !== 'input') return;
      if (!cursor) {
        triggerRejectedError(noCursorMsg ?? 'İmleç yok, bir ölçüye tıklayın');
        return;
      }

      const activeCursor = cursor;
      const mDef = score.measures.find((m) => m.id === activeCursor.measureId);
      if (!mDef) {
        triggerRejectedError(errorMsg);
        return;
      }

      const eventId = newId();
      const plan = planEnter(score, activeCursor, {
        kind: 'rest',
        baseType: activeDuration,
        dots: activeDots,
        tuplet: activeTuplet,
        eventId,
      });

      if (!plan.ok) {
        triggerRejectedError(errorMsg + fitDetail(score, activeCursor, activeDuration, activeDots));
        return;
      }

      const duration = durationTicks(activeDuration, activeDots, activeTuplet);
      const mIdx = score.measures.findIndex((m) => m.id === activeCursor.measureId);
      const mLength = measureTicks(mDef.timeSig);
      const isLastMeasure = mIdx === score.measures.length - 1;
      const willFinishMeasure = activeCursor.tick + duration >= mLength;

      if (isLastMeasure && willFinishMeasure) {
        executeCommand(appendMeasure());
      }

      const nextScore = executeCommand(
        enterRest(activeCursor, {
          baseType: activeDuration,
          dots: activeDots,
          tuplet: activeTuplet,
          eventId,
        })
      );

      setSelectedEventId(eventId);

      const nextCursor = advanceCursor(nextScore, activeCursor, duration);
      setCursor(nextCursor);
    },
    [mode, cursor, score, activeDuration, activeDots, activeTuplet, triggerRejectedError, executeCommand, setSelectedEventId]
  );

  const moveCursorDirection = useCallback(
    (direction: 'prev' | 'next') => {
      if (!cursor) return;
      const nextCursor = moveCursor(score, cursor, direction);
      setCursor(nextCursor);
      lastEnteredPitchRef.current = getLastNotePitchBeforeCursor(score, nextCursor);

      const staff = findStaff(score, nextCursor.staffId);
      const sm = staff?.measures[nextCursor.measureId];
      const voice = sm?.voices.find((v) => v.voiceIndex === nextCursor.voiceIndex);
      if (voice) {
        let t = 0;
        for (const ev of voice.events) {
          if (t === nextCursor.tick) {
            setSelectedEventId(ev.id);
            break;
          }
          t += ev.duration;
        }
      }
    },
    [cursor, score, setSelectedEventId]
  );

  // Shared tail of every cursor jump: sets the cursor, refreshes the pitch context
  // and selects the event that starts exactly at the new cursor position (if any).
  const applyCursorJump = useCallback(
    (nextCursor: ScoreCursor) => {
      setCursor(nextCursor);
      lastEnteredPitchRef.current = getLastNotePitchBeforeCursor(score, nextCursor);

      const staff = findStaff(score, nextCursor.staffId);
      const sm = staff?.measures[nextCursor.measureId];
      const voice = sm?.voices.find((v) => v.voiceIndex === nextCursor.voiceIndex);
      let foundId: string | null = null;
      if (voice) {
        let t = 0;
        for (const ev of voice.events) {
          if (t === nextCursor.tick) {
            foundId = ev.id;
            break;
          }
          t += ev.duration;
        }
      }
      setSelectedEventId(foundId);
    },
    [score, setSelectedEventId]
  );

  const moveCursorToScoreEdge = useCallback(
    (boundary: 'start' | 'end') => {
      if (!cursor) return;
      applyCursorJump(moveCursorToScoreBoundary(score, cursor, boundary));
    },
    [cursor, score, applyCursorJump]
  );

  const moveCursorToMeasure = useCallback(
    (direction: 'prev' | 'next') => {
      if (!cursor) return;
      applyCursorJump(moveCursorToAdjacentMeasure(score, cursor, direction));
    },
    [cursor, score, applyCursorJump]
  );

  const moveCursorToStaff = useCallback(
    (direction: 'up' | 'down') => {
      if (!cursor) return;
      applyCursorJump(moveCursorToStaffCore(score, cursor, direction));
    },
    [cursor, score, applyCursorJump]
  );

  const moveCursorToBoundary = useCallback(
    (boundary: 'start' | 'end') => {
      if (!cursor) return;
      const nextCursor = moveCursorToMeasureBoundary(score, cursor, boundary);
      setCursor(nextCursor);
      lastEnteredPitchRef.current = getLastNotePitchBeforeCursor(score, nextCursor);

      const staff = findStaff(score, nextCursor.staffId);
      const sm = staff?.measures[nextCursor.measureId];
      const voice = sm?.voices.find((v) => v.voiceIndex === nextCursor.voiceIndex);
      if (voice) {
        let t = 0;
        let found = false;
        for (const ev of voice.events) {
          if (t === nextCursor.tick) {
            setSelectedEventId(ev.id);
            found = true;
            break;
          }
          t += ev.duration;
        }
        if (!found) {
          setSelectedEventId(null);
        }
      } else {
        setSelectedEventId(null);
      }
    },
    [cursor, score, setSelectedEventId]
  );

  const setCursorToMeasure = useCallback(
    (measureId: string, tick = 0, staffId?: string) => {
      const staff = (staffId ? findStaff(score, staffId) : undefined) ?? firstStaff(score);
      const sId = staff?.id;
      const sm = staff?.measures[measureId];
      const voice1 = sm?.voices.find((v) => v.voiceIndex === 1);
      if (sId && voice1) {
        const nextC: ScoreCursor = { staffId: sId, voiceIndex: 1, measureId, tick };
        setCursor(nextC);
        lastEnteredPitchRef.current = getLastNotePitchBeforeCursor(score, nextC);
      }
    },
    [score]
  );

  const cycleVoiceDirection = useCallback(
    (direction: 'next' | 'prev') => {
      setCursor((curr) => {
        if (!curr) return null;
        return cycleVoice(score, curr, direction);
      });
    },
    [score]
  );

  const selectVoice = useCallback(
    (targetVoiceIndex: 1 | 2 | 3 | 4) => {
      setCursor((curr) => {
        if (!curr) return null;
        return switchToVoice(score, curr, targetVoiceIndex);
      });
    },
    [score]
  );

  return {
    mode,
    setMode,
    isInputMode,
    setIsInputMode,
    toggleInputMode,
    togglePositionMode,
    exitInputMode,
    activeDuration,
    setActiveDuration,
    activeDots,
    setActiveDots,
    toggleDot,
    activeTriplet,
    toggleTriplet,
    tupletRatio,
    setTupletRatio,
    isRestSelected,
    setIsRestSelected,
    toggleRestSelected,
    cursor,
    setCursor,
    cursorRef,
    lastEnteredPitchRef,
    enterPitchAtCursor,
    addChordPitchAtCursor,
    enterPitchDirect,
    enterRestAtCursor,
    moveCursorDirection,
    moveCursorToBoundary,
    moveCursorToScoreEdge,
    moveCursorToMeasure,
    moveCursorToStaff,
    cycleVoiceDirection,
    selectVoice,
    setCursorToMeasure,
  };
}
