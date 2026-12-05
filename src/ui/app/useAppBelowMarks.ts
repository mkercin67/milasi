// SPDX-License-Identifier: GPL-3.0-or-later
import { useCallback, useState } from 'react';
import { Command } from '../../core/commandTypes';
import { COMMON_FIGURES, formatFiguredBass } from '../../core/figuredBass';
import type { PedalStyle, Score } from '../../core/model';
import { setFiguredBass } from '../../core/notationCommands';
import type { Selection } from '../../core/selection';
import type { SelectedEventInfo } from './types';

export interface UseAppBelowMarksParams {
  selection: Selection;
  selectedEventInfo: SelectedEventInfo | null;
  executeCommand: (cmd: Command) => Score;
  /** Toggles a pedal on the target of the notation marks (selection, selected event, the note just entered). */
  applyPedal: (style: PedalStyle) => void;
  /** Changes the style of the pedals under the selection; does nothing when there are none. */
  applyPedalStyle: (style: PedalStyle) => void;
}

/** State and handlers of the figured bass dialog and the pedal button (M14-3). */
export function useAppBelowMarks({ selection, selectedEventInfo, executeCommand, applyPedal, applyPedalStyle }: UseAppBelowMarksParams) {
  const [isFiguredOpen, setIsFiguredOpen] = useState<boolean>(false);
  const [figuredEventId, setFiguredEventId] = useState<string | null>(null);
  const [figuredInput, setFiguredInput] = useState<string>('');
  const [pedalStyle, setPedalStyle] = useState<PedalStyle>('text');

  const handleOpenFigured = useCallback(() => {
    if (!selectedEventInfo) return;
    setFiguredEventId(selectedEventInfo.eventId);
    setFiguredInput(selectedEventInfo.event.figuredBass ? formatFiguredBass(selectedEventInfo.event.figuredBass) : '');
    setIsFiguredOpen(true);
  }, [selectedEventInfo]);

  const handleApplyFigured = useCallback(() => {
    if (figuredEventId) executeCommand(setFiguredBass(figuredEventId, figuredInput));
    setIsFiguredOpen(false);
  }, [executeCommand, figuredEventId, figuredInput]);

  const handleRemoveFigured = useCallback(() => {
    if (figuredEventId) executeCommand(setFiguredBass(figuredEventId, undefined));
    setIsFiguredOpen(false);
  }, [executeCommand, figuredEventId]);

  const handleTogglePedal = useCallback(() => {
    applyPedal(pedalStyle);
  }, [applyPedal, pedalStyle]);

  // The style box sets the style of the next pedal and also restyles the pedals under the selection (M14b)
  const changePedalStyle = useCallback(
    (style: PedalStyle) => {
      setPedalStyle(style);
      applyPedalStyle(style);
    },
    [applyPedalStyle]
  );

  return {
    isFiguredOpen,
    setIsFiguredOpen,
    figuredInput,
    setFiguredInput,
    commonFigures: COMMON_FIGURES,
    handleOpenFigured,
    handleApplyFigured,
    handleRemoveFigured,
    pedalStyle,
    changePedalStyle,
    handleTogglePedal,
    canTogglePedal: selection.kind === 'range' || selectedEventInfo !== null,
  };
}
