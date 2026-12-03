// SPDX-License-Identifier: GPL-3.0-or-later
import { useCallback, useMemo, useState } from 'react';
import { commonChordTexts, formatChordSymbol } from '../../core/chordSymbol';
import { Command } from '../../core/commandTypes';
import type { Finger, Score } from '../../core/model';
import { setChordSymbol, setFingerings } from '../../core/notationCommands';
import type { SelectedEventInfo } from './types';

export interface UseAppChordsParams {
  score: Score;
  selectedEventInfo: SelectedEventInfo | null;
  executeCommand: (cmd: Command) => Score;
}

/** State and handlers of the chord symbol dialog and the fingering dialog (M12-3). */
export function useAppChords({ score, selectedEventInfo, executeCommand }: UseAppChordsParams) {
  const [isChordOpen, setIsChordOpen] = useState<boolean>(false);
  const [chordEventId, setChordEventId] = useState<string | null>(null);
  const [chordInput, setChordInput] = useState<string>('');

  const [isFingerOpen, setIsFingerOpen] = useState<boolean>(false);
  const [fingerEventId, setFingerEventId] = useState<string | null>(null);
  const [fingers, setFingers] = useState<Array<Finger | undefined>>([]);

  const keySig = score.measures.find((m) => m.id === selectedEventInfo?.measureId)?.keySig ?? score.measures[0]?.keySig ?? 0;
  const commonChords = useMemo(() => commonChordTexts(keySig), [keySig]);

  const handleOpenChord = useCallback(() => {
    if (!selectedEventInfo) return;
    setChordEventId(selectedEventInfo.eventId);
    setChordInput(selectedEventInfo.event.chordSymbol ? formatChordSymbol(selectedEventInfo.event.chordSymbol) : '');
    setIsChordOpen(true);
  }, [selectedEventInfo]);

  const handleApplyChord = useCallback(() => {
    if (chordEventId) executeCommand(setChordSymbol(chordEventId, chordInput));
    setIsChordOpen(false);
  }, [executeCommand, chordEventId, chordInput]);

  const handleRemoveChord = useCallback(() => {
    if (chordEventId) executeCommand(setChordSymbol(chordEventId, undefined));
    setIsChordOpen(false);
  }, [executeCommand, chordEventId]);

  const handleOpenFingering = useCallback(() => {
    if (!selectedEventInfo || selectedEventInfo.event.kind !== 'note') return;
    setFingerEventId(selectedEventInfo.eventId);
    setFingers(selectedEventInfo.event.pitches.map((p) => p.fingering));
    setIsFingerOpen(true);
  }, [selectedEventInfo]);

  const handleSetFinger = useCallback((index: number, finger: Finger | undefined) => {
    setFingers((prev) => prev.map((f, i) => (i === index ? finger : f)));
  }, []);

  const handleApplyFingering = useCallback(() => {
    if (fingerEventId) executeCommand(setFingerings(fingerEventId, fingers));
    setIsFingerOpen(false);
  }, [executeCommand, fingerEventId, fingers]);

  return {
    isChordOpen,
    setIsChordOpen,
    chordInput,
    setChordInput,
    commonChords,
    handleOpenChord,
    handleApplyChord,
    handleRemoveChord,
    isFingerOpen,
    setIsFingerOpen,
    fingers,
    handleOpenFingering,
    handleSetFinger,
    handleApplyFingering,
  };
}
