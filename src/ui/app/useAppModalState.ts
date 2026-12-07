// SPDX-License-Identifier: GPL-3.0-or-later
import { useCallback, useState } from 'react';
import { FOLK_KEYS, MAKAM_KEYS, makamIdFor } from '../../turkish/makamKeys';
import { BarlineType, BeamGroupingMode, PageSetup, Score } from '../../core/model';
import {
  setBeamGrouping,
  setEndBarline,
  setKeySignature,
  setKeyAlters,
  setPageBreak,
  setPageSetup,
  setPickup,
  setRepeatEnd,
  setRepeatStart,
  toggleNavigation,
  setScoreMetadata,
  setKomaReminder,
  setMultiMeasureRests,
  setNoteSpacing,
  setTextFont,
  setScoreSignSet,
  setScoreTuning,
  setSystemBreak,
  setTempo,
  setTimeSignature,
  Command,
} from '../../core/commands';
import { CLEF_PRESETS, clefPresetId } from '../../core/clef';
import { buildNewScore } from './newScoreBuilder';
import { buildClefCommand, clefDialogTarget, clefInForce, ClefScope } from './clefDialog';
import { SelectedEventInfo } from './types';
import { NewScoreConfig } from '../NewScoreModal';
import { EditorMode } from '../keymap';

export interface UseAppModalStateParams {
  score: Score;
  selectedEventInfo: SelectedEventInfo | null;
  executeCommand: (cmd: Command) => Score;
  resetScore: (score: Score) => void;
  setMode: (mode: EditorMode) => void;
  deleteCurrentMeasure: () => { targetIndex: number; hasNotes: boolean } | null;
  confirmDeleteMeasure: (targetIndex: number) => void;
}

export function useAppModalState({
  score,
  selectedEventInfo,
  executeCommand,
  resetScore,
  setMode,
  deleteCurrentMeasure,
  confirmDeleteMeasure,
}: UseAppModalStateParams) {
  const [isNewModalOpen, setIsNewModalOpen] = useState<boolean>(false);
  const [isScoreInfoOpen, setIsScoreInfoOpen] = useState<boolean>(false);
  const [isPageSetupOpen, setIsPageSetupOpen] = useState<boolean>(false);
  const [scoreTitleInput, setScoreTitleInput] = useState<string>(score.meta.title || '');
  const [scoreSubtitleInput, setScoreSubtitleInput] = useState<string>(score.meta.subtitle || '');
  const [scoreComposerInput, setScoreComposerInput] = useState<string>(score.meta.composer || '');
  const [scoreArrangerInput, setScoreArrangerInput] = useState<string>(score.meta.arranger || '');
  /** The AEU tuning box of the score information dialog (M15-8). */
  const [scoreTuningInput, setScoreTuningInput] = useState<boolean>(score.meta.tuning === 'aeu');
  /** The sign set choice of the score information dialog (M15-7): true = folk music (digits over a sharp or flat). */
  const [scoreSignSetFolkInput, setScoreSignSetFolkInput] = useState<boolean>(score.meta.signSet === 'folk');
  /** The koma reminder choice of the score information dialog (M17). */
  const [scoreKomaReminderInput, setScoreKomaReminderInput] = useState<boolean>(score.meta.komaReminder === true);
  /** The multi-measure rest choice of the score information dialog (M19). */
  const [scoreMultiRestsInput, setScoreMultiRestsInput] = useState<boolean>(score.layoutSettings?.multiMeasureRests === true);
  /** The style choices of the score information dialog (M26). */
  const [scoreNoteSpacingInput, setScoreNoteSpacingInput] = useState<string>(score.layoutSettings?.noteSpacing ?? 'normal');
  const [scoreTextFontInput, setScoreTextFontInput] = useState<string>(score.layoutSettings?.textFont ?? 'serif');
  const [scoreBeamGroupingInput, setScoreBeamGroupingInput] = useState<BeamGroupingMode>(
    score.layoutSettings?.beamGrouping ?? 'beat'
  );

  // M7c-6 parts dialog
  const [isPartsModalOpen, setIsPartsModalOpen] = useState<boolean>(false);

  // M7c-4 clef dialog
  const [isClefModalOpen, setIsClefModalOpen] = useState<boolean>(false);
  const [clefInput, setClefInput] = useState<string>('treble');
  const [clefScope, setClefScope] = useState<ClefScope>('staff');

  // M6c Modals State
  const [isKeySigModalOpen, setIsKeySigModalOpen] = useState<boolean>(false);
  const [keySigInput, setKeySigInput] = useState<number>(0);
  /** Chosen makam id ('' = a normal key signature), M15-5. */
  const [makamInput, setMakamInput] = useState<string>('');
  const [keySigScope, setKeySigScope] = useState<'from-here' | 'score'>('from-here');

  const [isTimeSigModalOpen, setIsTimeSigModalOpen] = useState<boolean>(false);
  const [timeSigStrInput, setTimeSigStrInput] = useState<string>('4/4');
  const [timeSigScope, setTimeSigScope] = useState<'from-here' | 'score'>('from-here');

  const [isTempoModalOpen, setIsTempoModalOpen] = useState<boolean>(false);
  const [tempoBpmInput, setTempoBpmInput] = useState<number>(120);
  const [tempoBeatUnitInput, setTempoBeatUnitInput] = useState<number>(1.0);
  const [tempoTextInput, setTempoTextInput] = useState<string>('');
  const [tempoHideMetronomeInput, setTempoHideMetronomeInput] = useState<boolean>(false);

  const [isBarlineModalOpen, setIsBarlineModalOpen] = useState<boolean>(false);
  const [barlineInput, setBarlineInput] = useState<BarlineType>('single');
  const [isRepeatStartInput, setIsRepeatStartInput] = useState<boolean>(false);
  const [isRepeatEndInput, setIsRepeatEndInput] = useState<boolean>(false);
  const [isPickupBarline, setIsPickupBarline] = useState<boolean>(false);
  const [pickupTicksInput, setPickupTicksInput] = useState<number>(960);

  const [isResetAllConfirmOpen, setIsResetAllConfirmOpen] = useState<boolean>(false);
  const [isDeleteMeasurePromptOpen, setIsDeleteMeasurePromptOpen] = useState<boolean>(false);
  const [pendingDeleteMeasureIdx, setPendingDeleteMeasureIdx] = useState<number | null>(null);

  const handleDeleteMeasureWithPrompt = useCallback(() => {
    const res = deleteCurrentMeasure();
    if (!res) return;
    if (res.hasNotes) {
      setPendingDeleteMeasureIdx(res.targetIndex);
      setIsDeleteMeasurePromptOpen(true);
    } else {
      confirmDeleteMeasure(res.targetIndex);
    }
  }, [deleteCurrentMeasure, confirmDeleteMeasure]);

  const handleSaveScoreInfo = useCallback(() => {
    executeCommand(
      setScoreMetadata({
        title: scoreTitleInput,
        subtitle: scoreSubtitleInput,
        composer: scoreComposerInput,
        arranger: scoreArrangerInput,
      })
    );
    if (scoreBeamGroupingInput !== (score.layoutSettings?.beamGrouping ?? 'beat')) {
      executeCommand(setBeamGrouping(scoreBeamGroupingInput));
    }
    if (scoreTuningInput !== (score.meta.tuning === 'aeu')) {
      executeCommand(setScoreTuning(scoreTuningInput ? 'aeu' : undefined));
    }
    if (scoreSignSetFolkInput !== (score.meta.signSet === 'folk')) {
      executeCommand(setScoreSignSet(scoreSignSetFolkInput ? 'folk' : undefined));
    }
    if (scoreKomaReminderInput !== (score.meta.komaReminder === true)) {
      executeCommand(setKomaReminder(scoreKomaReminderInput));
    }
    if (scoreMultiRestsInput !== (score.layoutSettings?.multiMeasureRests === true)) {
      executeCommand(setMultiMeasureRests(scoreMultiRestsInput));
    }
    if (scoreNoteSpacingInput !== (score.layoutSettings?.noteSpacing ?? 'normal')) {
      executeCommand(setNoteSpacing(scoreNoteSpacingInput === 'tight' || scoreNoteSpacingInput === 'wide' ? scoreNoteSpacingInput : undefined));
    }
    if (scoreTextFontInput !== (score.layoutSettings?.textFont ?? 'serif')) {
      executeCommand(setTextFont(scoreTextFontInput === 'sans' ? 'sans' : undefined));
    }
    setIsScoreInfoOpen(false);
  }, [
    executeCommand,
    score.meta.tuning,
    score.meta.signSet,
    scoreTuningInput,
    scoreSignSetFolkInput,
    scoreKomaReminderInput,
    score.meta.komaReminder,
    scoreMultiRestsInput,
    scoreNoteSpacingInput,
    scoreTextFontInput,
    score.layoutSettings?.noteSpacing,
    score.layoutSettings?.textFont,
    score.layoutSettings?.multiMeasureRests,
    score.layoutSettings?.beamGrouping,
    scoreTitleInput,
    scoreSubtitleInput,
    scoreComposerInput,
    scoreArrangerInput,
    scoreBeamGroupingInput,
  ]);

  const handleOpenScoreInfo = useCallback(() => {
    setScoreTitleInput(score.meta.title || '');
    setScoreSubtitleInput(score.meta.subtitle || '');
    setScoreComposerInput(score.meta.composer || '');
    setScoreArrangerInput(score.meta.arranger || '');
    setScoreBeamGroupingInput(score.layoutSettings?.beamGrouping ?? 'beat');
    setScoreTuningInput(score.meta.tuning === 'aeu');
    setScoreSignSetFolkInput(score.meta.signSet === 'folk');
    setScoreKomaReminderInput(score.meta.komaReminder === true);
    setScoreMultiRestsInput(score.layoutSettings?.multiMeasureRests === true);
    setScoreNoteSpacingInput(score.layoutSettings?.noteSpacing ?? 'normal');
    setScoreTextFontInput(score.layoutSettings?.textFont ?? 'serif');
    setIsScoreInfoOpen(true);
  }, [
    score.layoutSettings?.noteSpacing,
    score.layoutSettings?.textFont,
    score.layoutSettings?.multiMeasureRests,
    score.meta.komaReminder,
    score.meta.tuning,
    score.meta.signSet,
    score.meta.title,
    score.meta.subtitle,
    score.meta.composer,
    score.meta.arranger,
    score.layoutSettings?.beamGrouping,
  ]);

  const handleOpenClefModal = useCallback(() => {
    const target = clefDialogTarget(score, selectedEventInfo?.eventId);
    setClefScope('staff');
    setClefInput(target ? clefPresetId(clefInForce(score, target, 'staff')) : 'treble');
    setIsClefModalOpen(true);
  }, [score, selectedEventInfo?.eventId]);

  // Switching the scope shows the clef that is in force for that scope
  const handleSetClefScope = useCallback(
    (scope: ClefScope) => {
      setClefScope(scope);
      const target = clefDialogTarget(score, selectedEventInfo?.eventId);
      if (target) setClefInput(clefPresetId(clefInForce(score, target, scope)));
    },
    [score, selectedEventInfo?.eventId]
  );

  const handleApplyClef = useCallback(() => {
    const target = clefDialogTarget(score, selectedEventInfo?.eventId);
    const preset = CLEF_PRESETS.find((p) => p.id === clefInput);
    if (target && preset) executeCommand(buildClefCommand(target, clefScope, preset.clef));
    setIsClefModalOpen(false);
  }, [clefInput, clefScope, executeCommand, score, selectedEventInfo?.eventId]);

  const handleOpenKeySigModal = useCallback(() => {
    const targetMeasure =
      score.measures.find((m) => m.id === selectedEventInfo?.measureId) ?? score.measures[0];
    setKeySigInput(targetMeasure?.keySig ?? 0);
    setMakamInput(makamIdFor(targetMeasure?.keyAlters));
    setIsKeySigModalOpen(true);
  }, [score.measures, selectedEventInfo?.measureId]);

  const handleApplyKeySig = useCallback(() => {
    const targetMeasure =
      score.measures.find((m) => m.id === selectedEventInfo?.measureId) ?? score.measures[0];
    if (targetMeasure) {
      const makam = [...MAKAM_KEYS, ...FOLK_KEYS].find((k) => k.id === makamInput);
      executeCommand(
        makam
          ? setKeyAlters(targetMeasure.id, makam.keyAlters, keySigScope)
          : setKeySignature(targetMeasure.id, keySigInput, keySigScope)
      );
    }
    setIsKeySigModalOpen(false);
  }, [executeCommand, keySigInput, makamInput, keySigScope, score.measures, selectedEventInfo?.measureId]);

  const handleOpenTimeSigModal = useCallback(() => {
    const targetMeasure =
      score.measures.find((m) => m.id === selectedEventInfo?.measureId) ?? score.measures[0];
    if (targetMeasure) {
      const { num, den } = targetMeasure.timeSig;
      // 'c' suffix = draw the symbol (C for 4/4, cut sign for 2/2) instead of digits
      const symbol =
        (targetMeasure.timeSigDisplay === 'common' && num === 4 && den === 4) ||
        (targetMeasure.timeSigDisplay === 'cut' && num === 2 && den === 2);
      setTimeSigStrInput(`${num}/${den}${symbol ? 'c' : ''}`);
    }
    setIsTimeSigModalOpen(true);
  }, [score.measures, selectedEventInfo?.measureId]);

  const handleApplyTimeSig = useCallback(() => {
    const targetMeasure =
      score.measures.find((m) => m.id === selectedEventInfo?.measureId) ?? score.measures[0];
    if (targetMeasure) {
      const symbol = timeSigStrInput.endsWith('c');
      const parts = timeSigStrInput.replace(/c$/, '').split('/').map((s) => parseInt(s, 10));
      if (parts.length === 2 && parts[0] > 0 && parts[1] > 0) {
        const display = symbol ? (parts[0] === 2 ? 'cut' : 'common') : 'numeric';
        executeCommand(
          setTimeSignature(targetMeasure.id, { num: parts[0], den: parts[1] }, timeSigScope, display)
        );
      }
    }
    setIsTimeSigModalOpen(false);
  }, [executeCommand, score.measures, selectedEventInfo?.measureId, timeSigScope, timeSigStrInput]);

  const handleOpenTempoModal = useCallback(() => {
    const targetMeasure =
      score.measures.find((m) => m.id === selectedEventInfo?.measureId) ?? score.measures[0];
    setTempoBpmInput(targetMeasure?.tempo?.bpm ?? 120);
    setTempoBeatUnitInput(targetMeasure?.tempo?.beatUnit ?? 1.0);
    setTempoTextInput(targetMeasure?.tempo?.tempoText ?? '');
    setTempoHideMetronomeInput(targetMeasure?.tempo?.hideMetronome ?? false);
    setIsTempoModalOpen(true);
  }, [score.measures, selectedEventInfo?.measureId]);

  const handleApplyTempo = useCallback(() => {
    const targetMeasure =
      score.measures.find((m) => m.id === selectedEventInfo?.measureId) ?? score.measures[0];
    if (targetMeasure) {
      executeCommand(
        setTempo(targetMeasure.id, {
          bpm: tempoBpmInput,
          beatUnit: tempoBeatUnitInput,
          tempoText: tempoTextInput,
          hideMetronome: tempoHideMetronomeInput,
        })
      );
    }
    setIsTempoModalOpen(false);
  }, [
    executeCommand,
    score.measures,
    selectedEventInfo?.measureId,
    tempoBeatUnitInput,
    tempoBpmInput,
    tempoTextInput,
    tempoHideMetronomeInput,
  ]);

  const handleOpenBarlineModal = useCallback(() => {
    const targetMeasure =
      score.measures.find((m) => m.id === selectedEventInfo?.measureId) ?? score.measures[0];
    setBarlineInput(targetMeasure?.endBarline ?? 'single');
    setIsRepeatStartInput(Boolean(targetMeasure?.repeatStart));
    setIsRepeatEndInput(Boolean(targetMeasure?.repeatEnd));
    setIsPickupBarline(Boolean(targetMeasure?.actualTicks));
    setPickupTicksInput(targetMeasure?.actualTicks ?? 960);
    setIsBarlineModalOpen(true);
  }, [score.measures, selectedEventInfo?.measureId]);

  const handleApplyBarline = useCallback(() => {
    const targetMeasure =
      score.measures.find((m) => m.id === selectedEventInfo?.measureId) ?? score.measures[0];
    if (targetMeasure) {
      executeCommand(setEndBarline(targetMeasure.id, barlineInput));
      executeCommand(setRepeatStart(targetMeasure.id, isRepeatStartInput));
      executeCommand(setRepeatEnd(targetMeasure.id, isRepeatEndInput));
      if (targetMeasure.id === score.measures[0].id) {
        executeCommand(setPickup(targetMeasure.id, isPickupBarline ? pickupTicksInput : null));
      }
    }
    setIsBarlineModalOpen(false);
  }, [
    barlineInput,
    executeCommand,
    isPickupBarline,
    isRepeatEndInput,
    isRepeatStartInput,
    pickupTicksInput,
    score.measures,
    selectedEventInfo?.measureId,
  ]);

  const handleToggleRepeatStart = useCallback(() => {
    const targetMeasure =
      score.measures.find((m) => m.id === selectedEventInfo?.measureId) ?? score.measures[0];
    if (targetMeasure) {
      executeCommand(setRepeatStart(targetMeasure.id, !targetMeasure.repeatStart));
    }
  }, [executeCommand, score.measures, selectedEventInfo?.measureId]);

  const handleSetNavigation = useCallback(
    (key: Parameters<typeof toggleNavigation>[1]) => {
      const targetMeasure = score.measures.find((m) => m.id === selectedEventInfo?.measureId) ?? score.measures[0];
      if (targetMeasure) executeCommand(toggleNavigation(targetMeasure.id, key));
    },
    [executeCommand, score.measures, selectedEventInfo?.measureId]
  );

  const handleToggleSystemBreak = useCallback(() => {
    const targetMeasure =
      score.measures.find((m) => m.id === selectedEventInfo?.measureId) ?? score.measures[0];
    if (targetMeasure) {
      executeCommand(setSystemBreak(targetMeasure.id, !targetMeasure.systemBreakBefore));
    }
  }, [executeCommand, score.measures, selectedEventInfo?.measureId]);

  const handleTogglePageBreak = useCallback(() => {
    const targetMeasure =
      score.measures.find((m) => m.id === selectedEventInfo?.measureId) ?? score.measures[0];
    if (targetMeasure) {
      executeCommand(setPageBreak(targetMeasure.id, !targetMeasure.pageBreakBefore));
    }
  }, [executeCommand, score.measures, selectedEventInfo?.measureId]);

  const handleSavePageSetup = useCallback(
    (setup: PageSetup) => {
      executeCommand(setPageSetup(setup));
      setIsPageSetupOpen(false);
    },
    [executeCommand]
  );

  const handleToggleRepeatEnd = useCallback(() => {
    const targetMeasure =
      score.measures.find((m) => m.id === selectedEventInfo?.measureId) ?? score.measures[0];
    if (targetMeasure) {
      executeCommand(setRepeatEnd(targetMeasure.id, !targetMeasure.repeatEnd));
    }
  }, [executeCommand, score.measures, selectedEventInfo?.measureId]);

  const handleCreateNewScore = (config: NewScoreConfig) => {
    const t0 = performance.now();
    const fresh = buildNewScore(config);
    resetScore(fresh);
    setMode('select');
    const elapsed = performance.now() - t0;
    console.log(`[PERF] createEmptyScore & resetScore took: ${elapsed.toFixed(2)} ms`);
  };

  return {
    isNewModalOpen,
    setIsNewModalOpen,
    isScoreInfoOpen,
    setIsScoreInfoOpen,
    isPageSetupOpen,
    setIsPageSetupOpen,
    handleSavePageSetup,
    handleToggleSystemBreak,
    handleTogglePageBreak,
    scoreTitleInput,
    setScoreTitleInput,
    scoreSubtitleInput,
    setScoreSubtitleInput,
    scoreComposerInput,
    setScoreComposerInput,
    scoreArrangerInput,
    setScoreArrangerInput,
    scoreBeamGroupingInput,
    setScoreBeamGroupingInput,
    scoreTuningInput,
    setScoreTuningInput,
    scoreSignSetFolkInput,
    setScoreSignSetFolkInput,
    scoreKomaReminderInput,
    setScoreKomaReminderInput,
    scoreMultiRestsInput,
    setScoreMultiRestsInput,
    scoreNoteSpacingInput,
    setScoreNoteSpacingInput,
    scoreTextFontInput,
    setScoreTextFontInput,
    isPartsModalOpen,
    setIsPartsModalOpen,
    isClefModalOpen,
    setIsClefModalOpen,
    clefInput,
    setClefInput,
    clefScope,
    handleSetClefScope,
    isKeySigModalOpen,
    setIsKeySigModalOpen,
    keySigInput,
    setKeySigInput,
    makamInput,
    setMakamInput,
    keySigScope,
    setKeySigScope,
    isTimeSigModalOpen,
    setIsTimeSigModalOpen,
    timeSigStrInput,
    setTimeSigStrInput,
    timeSigScope,
    setTimeSigScope,
    isTempoModalOpen,
    setIsTempoModalOpen,
    tempoBpmInput,
    setTempoBpmInput,
    tempoBeatUnitInput,
    setTempoBeatUnitInput,
    tempoTextInput,
    setTempoTextInput,
    tempoHideMetronomeInput,
    setTempoHideMetronomeInput,
    isBarlineModalOpen,
    setIsBarlineModalOpen,
    barlineInput,
    setBarlineInput,
    isRepeatStartInput,
    setIsRepeatStartInput,
    isRepeatEndInput,
    setIsRepeatEndInput,
    isPickupBarline,
    setIsPickupBarline,
    pickupTicksInput,
    setPickupTicksInput,
    isResetAllConfirmOpen,
    setIsResetAllConfirmOpen,
    isDeleteMeasurePromptOpen,
    setIsDeleteMeasurePromptOpen,
    pendingDeleteMeasureIdx,
    setPendingDeleteMeasureIdx,
    handleDeleteMeasureWithPrompt,
    handleSaveScoreInfo,
    handleOpenScoreInfo,
    handleOpenClefModal,
    handleApplyClef,
    handleOpenKeySigModal,
    handleApplyKeySig,
    handleOpenTimeSigModal,
    handleApplyTimeSig,
    handleOpenTempoModal,
    handleApplyTempo,
    handleOpenBarlineModal,
    handleApplyBarline,
    handleToggleRepeatStart,
    handleToggleRepeatEnd,
    handleSetNavigation,
    handleCreateNewScore,
  };
}
