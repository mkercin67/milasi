// SPDX-License-Identifier: GPL-3.0-or-later
import { useCallback, useState } from 'react';
import { Command, setRehearsal, setTextMarks } from '../../core/commands';
import { type Score, type TextMark, type TextMarkStyle } from '../../core/model';
import { applyTextMarkForm, nextRehearsalSuggestion, normalizeRehearsal } from '../../core/textMarks';
import type { SelectedEventInfo } from './types';

export interface UseAppTextMarksParams {
  score: Score;
  selectedEventInfo: SelectedEventInfo | null;
  executeCommand: (cmd: Command) => Score;
}

/** State and handlers of the text dialog and the rehearsal mark dialog (M10-3). */
export function useAppTextMarks({ score, selectedEventInfo, executeCommand }: UseAppTextMarksParams) {
  // Text dialog
  const [isTextMarkOpen, setIsTextMarkOpen] = useState<boolean>(false);
  const [textEventId, setTextEventId] = useState<string | null>(null);
  const [textMarks, setTextMarksDraft] = useState<TextMark[]>([]);
  const [textEditIndex, setTextEditIndex] = useState<number | null>(null);
  const [textInput, setTextInput] = useState<string>('');
  const [textStyle, setTextStyle] = useState<TextMarkStyle>('expression');
  const [textPlacement, setTextPlacement] = useState<'above' | 'below'>('above');

  // Rehearsal dialog
  const [isRehearsalOpen, setIsRehearsalOpen] = useState<boolean>(false);
  const [rehearsalText, setRehearsalText] = useState<string>('');

  const rehearsalMeasure = score.measures.find((m) => m.id === selectedEventInfo?.measureId) ?? score.measures[0];

  const resetForm = useCallback(() => {
    setTextEditIndex(null);
    setTextInput('');
    setTextStyle('expression');
    setTextPlacement('above');
  }, []);

  const handleOpenTextMark = useCallback(() => {
    if (!selectedEventInfo) return;
    setTextEventId(selectedEventInfo.eventId);
    setTextMarksDraft(selectedEventInfo.event.texts ? [...selectedEventInfo.event.texts] : []);
    resetForm();
    setIsTextMarkOpen(true);
  }, [selectedEventInfo, resetForm]);

  const handlePickExpression = useCallback((text: string, style: TextMarkStyle) => {
    setTextInput(text);
    setTextStyle(style);
  }, []);

  /** The draft with the form added (or replacing the mark being edited); the draft itself when the form is empty. */
  const draftWithForm = useCallback(
    (): TextMark[] => applyTextMarkForm(textMarks, textEditIndex, { text: textInput, style: textStyle, placement: textPlacement }),
    [textInput, textStyle, textPlacement, textMarks, textEditIndex]
  );

  const handleSubmitTextForm = useCallback(() => {
    setTextMarksDraft(draftWithForm());
    resetForm();
  }, [draftWithForm, resetForm]);

  const handleEditTextMark = useCallback(
    (index: number) => {
      const m = textMarks[index];
      if (!m) return;
      setTextEditIndex(index);
      setTextInput(m.text);
      setTextStyle(m.style);
      setTextPlacement(m.placement);
    },
    [textMarks]
  );

  const handleRemoveTextMark = useCallback(
    (index: number) => {
      setTextMarksDraft((prev) => prev.filter((_, i) => i !== index));
      resetForm();
    },
    [resetForm]
  );

  const handleApplyTextMark = useCallback(() => {
    if (textEventId) executeCommand(setTextMarks(textEventId, draftWithForm()));
    setIsTextMarkOpen(false);
  }, [executeCommand, textEventId, draftWithForm]);

  const handleOpenRehearsal = useCallback(() => {
    setRehearsalText(rehearsalMeasure?.rehearsal ?? nextRehearsalSuggestion(score.measures));
    setIsRehearsalOpen(true);
  }, [rehearsalMeasure, score.measures]);

  const handleApplyRehearsal = useCallback(() => {
    const text = normalizeRehearsal(rehearsalText);
    if (rehearsalMeasure && text) executeCommand(setRehearsal(rehearsalMeasure.id, text));
    setIsRehearsalOpen(false);
  }, [executeCommand, rehearsalMeasure, rehearsalText]);

  const handleRemoveRehearsal = useCallback(() => {
    if (rehearsalMeasure) executeCommand(setRehearsal(rehearsalMeasure.id, undefined));
    setIsRehearsalOpen(false);
  }, [executeCommand, rehearsalMeasure]);

  return {
    isTextMarkOpen,
    setIsTextMarkOpen,
    textMarks,
    textEditIndex,
    textInput,
    setTextInput,
    textStyle,
    setTextStyle,
    textPlacement,
    setTextPlacement,
    handleOpenTextMark,
    handlePickExpression,
    handleSubmitTextForm,
    handleEditTextMark,
    handleRemoveTextMark,
    handleApplyTextMark,
    isRehearsalOpen,
    setIsRehearsalOpen,
    rehearsalText,
    setRehearsalText,
    rehearsalMeasure,
    handleOpenRehearsal,
    handleApplyRehearsal,
    handleRemoveRehearsal,
  };
}
