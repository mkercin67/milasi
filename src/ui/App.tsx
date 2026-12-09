// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Main application shell for ScoreForge editor.
 *
 * Coordinates toolbar, score canvas, status bar, modal dialogs,
 * keyboard interaction, and automated verification states.
 */

import React, { useMemo, useRef, useState } from 'react';
import { Pitch, Score } from '../core/model';
import { ScoreCursor } from '../core/input';
import { autoProgram } from '../core/partSound';
import { isPercussionInstrument } from '../core/instruments';
import { clearAutosave, loadAutosave } from '../io/storage';
import { LayoutResult } from '../layout/types';
import { PerfSample } from './Diagnostics';
import { formatPitchName, I18nProvider, useI18n } from './i18n';
import { EditorMode } from './keymap';
import { ErrorBoundary } from './ErrorBoundary';
import { ScoreView } from './ScoreView';
import { StatusBar } from './StatusBar';
import { Toolbar } from './Toolbar';
import { useEditor } from './useEditor';
import { AppModals } from './app/AppModals';
import { TransposeModal } from './app/modals/TransposeModal';
import { transposeScore } from '../core/transposeScore';
import { LyricsEditorOverlay } from './app/LyricsEditorOverlay';
import { useAppPlayback } from './app/useAppPlayback';
import { prepareScoreSave, useAppStorage } from './app/useAppStorage';
import { useAppKeyboard } from './app/useAppKeyboard';
import { PANEL_WIDTH_PRESETS, useWorkspace, workWidthSpaces } from './app/useWorkspace';
import { ShortcutsModal } from './app/modals/ShortcutsModal';
import { useAppModalState } from './app/useAppModalState';
import { useAppChords } from './app/useAppChords';
import { useAppBelowMarks } from './app/useAppBelowMarks';
import { useAppTextMarks } from './app/useAppTextMarks';
import { RehearsalModal } from './app/modals/RehearsalModal';
import { ChordSymbolModal } from './app/modals/ChordSymbolModal';
import { FiguredBassModal } from './app/modals/FiguredBassModal';
import { AboutModal } from './app/modals/AboutModal';
import { FingeringModal } from './app/modals/FingeringModal';
import { TextMarkModal } from './app/modals/TextMarkModal';
import { useAppLyrics } from './app/useAppLyrics';
import { useAppVerificationStates } from './app/useAppVerificationStates';
import { useAppValidation } from './app/useAppValidation';
import { useAppTestHooks } from './app/useAppTestHooks';
import { TwoVoiceTipBanner } from './TwoVoiceTipBanner';
import { findStaff, firstStaff, staffPosition } from '../core/staffLookup';
import { eventsInRange, findEventContext } from '../core/selection';
import { staffKeySig, staffSoundingOffset } from '../core/transposition';
import { pitchFromMidiKey } from '../io/midiInput';
import { useMidiInput } from './app/useMidiInput';
import { defaultPageSetup } from '../core/pageSetup';
import { PrintJob } from './PrintJob';
import { downloadFile } from './app/downloadFile';
import { extractPart, partFileName } from '../core/partExtraction';
import { ABC_MIME, abcFileBytes, abcFileName } from '../io/abc/files';
import { exportMidi } from '../playback/midiExport';
import { MIDI_MIME, midiFileName } from '../playback/midiFiles';
import { audioTriggers, WAV_MIME, wavFileName, mp3FileName } from '../playback/exportAudio';
import { indexedDbSoundFontStore } from '../playback';
import { renderExportAudio } from './app/soundEngines';
import { encodeWav } from '../playback/wav';
import { encodeMp3, MP3_MIME } from '../playback/mp3';
import { ImportReportModal } from './app/modals/ImportReportModal';
import { ExportModal, type ExportChoice } from './app/modals/ExportModal';
import { MUSICXML_MIME, musicXmlFileBytes, musicXmlFileName } from '../io/musicxml/files';
import { PageView } from './PageView';
import type { ViewMode } from './toolbar/ToolbarSettings';
import { MixerDockLive } from './toolbar/MixerPanel';

declare global {
  interface Window {
    __perf?: number[];
    __perfT0?: number;
    __applyRawOverrideForTest?: (eventId: string, dx: number, dy: number) => void;
    __getScoreForTest?: () => Score;
    __getEditorStateForTest?: () => {
      mode: EditorMode;
      selectedEventId: string | null;
      cursor: unknown;
    };
    __printPerfTable?: () => {
      first10: { p50: number; p95: number };
      last10: { p50: number; p95: number };
      total: { count: number; p50: number; p95: number };
    };
  }
}

const EditorShell: React.FC = () => {
  const { t, turkishTools } = useI18n();
  const {
    score,
    canUndo,
    canRedo,
    executeCommand,
    undo,
    redo,
    resetScore,
    selectedEventId,
    selectEvent,
    selectNext,
    selectedEventInfo,
    mode,
    setMode,
    togglePositionMode,
    cursor,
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
    currentMeasureNumber,
    rejectedError,
    triggerRejectedError,
    toggleInputMode,
    exitInputMode,
    setCursorToMeasure,
    moveCursorDirection,
    moveCursorToBoundary,
    moveCursorToScoreEdge,
    moveCursorToMeasure,
    moveCursorToStaff,
    cycleVoiceDirection,
    selectVoice,
    lastEnteredPitchRef,
    enterPitchAtCursor,
    addChordPitchAtCursor,
    enterPitchDirect,
    changeEventPitch,
    enterRestAtCursor,
    applyEventOverride,
    clearEventOverride,
    clearAllEventOverrides,
    hasSelectedOverride,
    hasAnyOverride,
    selectedOverride,
    scoreRef,
    editorStateRef,
    selection,
    selectedEventIds,
    selectedRange,
    rangeInfo,
    setRangeSelection,
    extendSelectionTo,
    extendSelectionDirection,
    selectAllInStaff,
    selectMeasureAllVoices,
    copySelection,
    cutSelection,
    pasteClipboard,
    deleteSelection,
    transposeSelection,
    cycleAccidentalSelection,
    applyKoma,
    resetAccidentalSelection,
    toggleTieSelection,
    isDirty,
    markClean,
    insertNewMeasure,
    deleteCurrentMeasure,
    confirmDeleteMeasure,
    applyDynamic,
    applyArticulation,
    applySlur,
    applyFermata,
    applyHairpin,
    applyOttava,
    applyArpeggio,
    applyGlissando,
    applyTrillLine,
    applyCourtesyAccidental,
    applyPhraseMark,
    applyOrnament,
    applyBowing,
    graceEntry,
    toggleGraceEntry,
    clearGraces,
    handleGraceKey,
    clearNotations,
    applyPedal,
    applyPedalStyle,
  } = useEditor();

  const [isDiagnosticsOpen, setIsDiagnosticsOpen] = useState<boolean>(false);
  const [isAboutOpen, setIsAboutOpen] = useState<boolean>(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState<boolean>(false);
  const workspace = useWorkspace();
  const [notationPanelHost, setNotationPanelHost] = useState<HTMLElement | null>(null);
  const [isNotationPanelOpen, setIsNotationPanelOpen] = useState<boolean>(true);
  const showNotationPanel = workspace.toolbarLayout === 'panel' && !workspace.focusMode;
  const [isTransposeOpen, setIsTransposeOpen] = useState<boolean>(false);
  const [isMixerOpen, setIsMixerOpen] = useState<boolean>(false);
  const perfSamplesRef = useRef<PerfSample[]>([]);
  const [perfSamples, setPerfSamples] = useState<PerfSample[]>([]);
  const [hoverPitch, setHoverPitch] = useState<Pitch | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{ pitch: Pitch; measureNumber: number } | null>(null);
  const [dragStatus, setDragStatus] = useState<string | null>(null);

  const latestLayoutRef = useRef<LayoutResult | null>(null);

  // Storage and autosave
  const {
    isUnsavedPromptOpen,
    setIsUnsavedPromptOpen,
    pendingAction,
    setPendingAction,
    isRestorePromptOpen,
    setIsRestorePromptOpen,
    restoreData,
    setRestoreData,
    historyVersions,
    handleSelectHistoryVersion,
    statusToast,
    importIssues,
    setImportIssues,
    setStatusToast,
    fileInputRef,
    handleSave,
    handleOpenClick,
    handleFileChange,
  } = useAppStorage({
    score,
    isDirty,
    markClean,
    resetScore,
  });

  // Playback engine and lookahead player
  const {
    player,
    previewPlayer,
    isPlaying,
    isPaused,
    activePlaybackEventIds,
    playbackSeconds,
    volume,
    isMuted,
    previewSound,
    mixer,
    setMixer,
    practice,
    setPractice,
    handleTogglePlay,
    handleStop,
    handleChangeTempo,
    handleChangePartSound,
    handleChangePartDrum,
    handleChangePartPan,
    getLevels,
    handleVolumeChange,
    handleToggleMute,
    handleTogglePreviewSound,
    soundSettings,
  } = useAppPlayback({
    score,
    selectedEventId,
    selection,
    executeCommand,
  });

  // Modal dialog states & handlers
  const modalState = useAppModalState({
    score,
    selectedEventInfo,
    executeCommand,
    resetScore,
    setMode,
    deleteCurrentMeasure,
    confirmDeleteMeasure,
  });

  // Text marks and rehearsal marks (M10-3)
  const textMarkState = useAppTextMarks({ score, selectedEventInfo, executeCommand });
  // Chord symbols and fingering (M12-3)
  const chordState = useAppChords({ score, selectedEventInfo, executeCommand });
  // Figured bass and piano pedal (M14-3)
  const belowState = useAppBelowMarks({ selection, selectedEventInfo, executeCommand, applyPedal, applyPedalStyle });

  // Verification states (?state=...)
  useAppVerificationStates({
    resetScore,
    setMode,
    setActiveDuration,
    setActiveDots,
    enterPitchAtCursor,
    enterRestAtCursor,
    moveCursorDirection,
    undo,
    triggerRejectedError,
    setIsNewModalOpen: modalState.setIsNewModalOpen,
    t,
  });

  // Lyrics editing (Milestone 6d)
  const {
    lyricsInputValue,
    handleLyricsKeyDown,
    handleLyricsChange,
    handleLyricsPaste,
    handleToggleNoteNames,
    handleClearLyrics,
    lyricsVerse,
    setLyricsVerse,
    handleNewVerse,
    canAddLyricsVerse,
  } = useAppLyrics({
    score,
    selectedEventId,
    selectEvent,
    mode,
    setMode,
    executeCommand,
    selection,
  });

  // Validation burst management (P2)
  const {
    validationProblems,
    errorCount,
    warningCount,
    validateSynchronously,
  } = useAppValidation(score);

  const handleUndo = React.useCallback(() => {
    undo();
    validateSynchronously();
  }, [undo, validateSynchronously]);

  const handleRedo = React.useCallback(() => {
    redo();
    validateSynchronously();
  }, [redo, validateSynchronously]);

  const handleTogglePlayValidated = React.useCallback(() => {
    validateSynchronously();
    handleTogglePlay();
  }, [validateSynchronously, handleTogglePlay]);

  if (typeof window !== 'undefined') {
    const w = window as unknown as { __componentRenders?: Record<string, number> };
    if (!w.__componentRenders) w.__componentRenders = {};
    w.__componentRenders.EditorShell = (w.__componentRenders.EditorShell || 0) + 1;
  }

  // Keyboard integration
  useAppKeyboard({
    toggleFocusMode: workspace.toggleFocusMode,
    openShortcuts: () => setIsShortcutsOpen(true),
    mode,
    setMode,
    togglePositionMode,
    toggleInputMode,
    exitInputMode,
    undo: handleUndo,
    redo: handleRedo,
    selectedEventId,
    selectEvent,
    selectNext,
    selectedEventInfo,
    selectedRange,
    selection,
    selectAllInStaff,
    selectMeasureAllVoices,
    copySelection,
    cutSelection,
    pasteClipboard,
    insertNewMeasure,
    handleDeleteMeasureWithPrompt: modalState.handleDeleteMeasureWithPrompt,
    extendSelectionDirection,
    cycleAccidentalSelection,
    applyKoma: turkishTools ? applyKoma : undefined,
    resetAccidentalSelection,
    toggleTieSelection,
    applySlur,
    applyFermata,
    applyPhraseMark,
    handleGraceKey,
    clearNotations,
    moveCursorDirection,
    moveCursorToBoundary,
    moveCursorToScoreEdge,
    moveCursorToMeasure,
    moveCursorToStaff,
    cycleVoiceDirection,
    transposeSelection,
    executeCommand,
    previewPlayer,
    clearEventOverride,
    applyEventOverride,
    hasSelectedOverride,
    latestLayoutRef,
    deleteSelection,
    enterRestAtCursor,
    enterPitchAtCursor,
    addChordPitchAtCursor,
    toggleDot,
    toggleTriplet,
    triggerRejectedError,
    setActiveDuration,
    setIsRestSelected,
    applyDynamic,
    applyArticulation,
    setDragStatus,
    perfSamplesRef,
    isDiagnosticsOpen,
    setIsDiagnosticsOpen,
    setPerfSamples,
    player,
    handleSave,
    handleOpenClick,
    lastEnteredPitchRef,
    t,
  });

  // Test and performance hooks
  useAppTestHooks({
    executeCommand,
    selectEvent,
    resetScore,
    scoreRef,
    editorStateRef,
  });

  // The entry preview sounds at the pitch of the staff being edited (a transposing staff sounds lower or higher, M9b-6).
  React.useEffect(() => {
    previewPlayer.soundingOffset = () =>
      staffSoundingOffset(score, cursor?.staffId ?? (selectedEventId ? findEventContext(score, selectedEventId)?.staffId : undefined));
  }, [previewPlayer, score, cursor, selectedEventId]);

  // The entry preview follows the score's tuning (M15-8).
  React.useEffect(() => {
    previewPlayer.tuning = score.meta.tuning;
  }, [previewPlayer, score.meta.tuning]);

  const handlePreviewPitches = React.useCallback((pitches: Pitch[]) => {
    previewPlayer.previewPitches(pitches);
  }, [previewPlayer]);

  const handleLayoutChange = React.useCallback((layout: LayoutResult) => {
    latestLayoutRef.current = layout;
  }, []);

  const handleEnterPitchDirect = (pitch: Pitch, customCursor?: ScoreCursor) => {
    previewPlayer.previewPitches([pitch], customCursor ? staffSoundingOffset(score, customCursor.staffId) : undefined);
    enterPitchDirect(pitch, customCursor);
  };

  const handleChangePitch = (eventId: string, pitches: Pitch[]) => {
    previewPlayer.previewPitches(pitches);
    changeEventPitch(eventId, pitches);
  };

  const activeMeasureId = cursor?.measureId ?? score.measures[0]?.id;
  const activeStaffMeasure = (findStaff(score, cursor?.staffId) ?? firstStaff(score))?.measures[activeMeasureId];
  const [viewMode, setViewMode] = useState<ViewMode>('continuous');
  const [isPrinting, setIsPrinting] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const pageSetupInForce = useMemo(() => score.pageSetup ?? defaultPageSetup(), [score.pageSetup]);

  const voicesWithContent = useMemo(() => {
    if (!activeStaffMeasure) return [];
    const res: number[] = [];
    for (const v of activeStaffMeasure.voices) {
      if (v.events.some((e) => e.kind === 'note')) {
        res.push(v.voiceIndex);
      }
    }
    return res;
  }, [activeStaffMeasure]);

  // The names on top of the metronome and master strips: the click sound and the sound source in use (M13-3c-6).
  const mixerSoundLabels = useMemo(() => {
    if (!soundSettings) return undefined;
    const builtin = soundSettings.source.kind === 'builtin' || soundSettings.status.phase === 'fallback';
    const source = builtin ? t('toolbar.soundBuiltin') : soundSettings.source.kind === 'custom' ? (soundSettings.customName ?? t('toolbar.sound')) : 'MuseScore General';
    return { click: builtin ? t('mixer.clickTone') : t('mixer.clickSound'), source };
  }, [soundSettings, t]);

  const mixerParts = useMemo(
    () => score.parts.map((p) => ({
        id: p.id,
        name: p.name,
        sound: p.sound,
        pan: p.pan,
        drumKey: p.drumKey,
        percussion: p.drumKey !== undefined || isPercussionInstrument(p.instrument) || isPercussionInstrument(p.name),
        autoSound: p.drumKey === undefined ? autoProgram(p) : undefined,
      })),
    [score.parts]
  );

  /** The keys of a MIDI keyboard (M28): sounded, and entered at the cursor as one note or chord in note entry mode. */
  const handleMidiKeys = (keys: number[]): void => {
    const staffId = cursor?.staffId;
    const shift = staffSoundingOffset(score, staffId);
    const keySig = cursor ? staffKeySig(score, cursor.staffId, cursor.measureId) : 0;
    const pitches = keys.map((k) => pitchFromMidiKey(k, keySig, shift));
    previewPlayer.previewPitches(pitches, shift);
    enterPitchDirect(pitches);
  };
  const [midiEnabled, setMidiEnabled] = React.useState(false);
  const midi = useMidiInput(midiEnabled, handleMidiKeys);

  /** Saves one part as a score of its own (M27): a download, the open score is not touched. */
  const handleExtractPart = React.useCallback(
    (partId: string) => {
      const extracted = extractPart(score, partId);
      const part = score.parts.find((x) => x.id === partId);
      if (!extracted || !part) return;
      downloadFile(new TextEncoder().encode(prepareScoreSave(extracted).envelopeJson), partFileName(score, part), 'application/json');
      setStatusToast({ message: t('status.partExtracted', { name: part.name }), type: 'success' });
    },
    [score, setStatusToast, t]
  );

  const startPanelResize = (e: React.PointerEvent<HTMLDivElement>): void => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = workspace.panelWidth;
    const direction = workspace.panelSide === 'left' ? 1 : -1;
    const move = (ev: PointerEvent): void => workspace.setPanelWidth(startWidth + direction * (ev.clientX - startX));
    const up = (): void => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  // The panel never scrolls sideways (the browser may do it when a button inside takes the focus)
  const keepScrolledLeft = (e: React.UIEvent<HTMLElement>): void => {
    if (e.currentTarget.scrollLeft !== 0) e.currentTarget.scrollLeft = 0;
  };
  const notationAside = showNotationPanel ? (
      <aside
        data-testid="notation-panel"
        aria-label={t('workspace.panelTitle')}
        onScroll={keepScrolledLeft}
        style={{
          display: 'flex',
          flexDirection: 'column',
          flexShrink: 0,
          width: isNotationPanelOpen ? `${workspace.panelWidth}px` : '30px',
          position: 'relative',
          backgroundColor: '#ffffff',
          borderRight: workspace.panelSide === 'left' ? '1px solid #e2e8f0' : 'none',
          borderLeft: workspace.panelSide === 'right' ? '1px solid #e2e8f0' : 'none',
          overflow: 'hidden',
        }}
      >
        <button
          type="button"
          data-testid="btn-notation-panel-toggle"
          title={isNotationPanelOpen ? t('workspace.panelHide') : t('workspace.panelShow')}
          onClick={(e) => {
            e.currentTarget.blur();
            setIsNotationPanelOpen((open) => !open);
          }}
          style={{
            padding: '0.3rem 0.4rem',
            fontSize: '0.8rem',
            border: 'none',
            borderBottom: '1px solid #e2e8f0',
            backgroundColor: '#f8fafc',
            color: '#475569',
            cursor: 'pointer',
            textAlign: isNotationPanelOpen ? 'left' : 'center',
          }}
        >
          {isNotationPanelOpen ? `${workspace.panelSide === 'left' ? '‹' : '›'} ${t('workspace.panelTitle')}` : workspace.panelSide === 'left' ? '›' : '‹'}
        </button>
        <style>{`[data-testid="notation-panel-host"] div { flex-wrap: wrap !important; max-width: 100%; min-width: 0; } [data-testid="notation-panel-host"] [data-testid="panel-notations"] { display: flex !important; } [data-testid="notation-panel-host"] [data-testid="koma-toolbar"] { display: flex !important; flex-wrap: wrap !important; max-width: 100%; } [data-testid="notation-panel-host"] [data-testid="koma-toolbar"] { order: 10; } [data-testid="notation-panel-host"] [data-notation-group="koma"] { order: 10; } [data-testid="notation-panel-host"] [data-notation-group] div[style*="width: 1px"] { display: none !important; } [data-testid="notation-panel-host"] [data-mode-btn] { padding: 0.3rem 0.35rem !important; font-size: 0.8rem !important; } [data-testid="notation-panel-host"] [data-voice-btn] { padding: 0.3rem 0.4rem !important; font-size: 0.75rem !important; } [data-testid="notation-panel-host"] [data-testid="panel-entry"] button:not([data-mode-btn]):not([data-voice-btn]) { padding-left: 0.3rem !important; padding-right: 0.3rem !important; min-width: 0 !important; } [data-testid="notation-panel-host"] [data-testid="btn-clear-notations"], [data-testid="notation-panel-host"] [data-testid="btn-clear-lyrics"], [data-testid="notation-panel-host"] [data-testid="btn-note-names"] { font-size: 0.7rem !important; padding: 0.15rem 0.3rem !important; white-space: nowrap; } [data-testid="notation-panel-host"] [data-testid="btn-clear-notations"] { order: -3; } [data-testid="notation-panel-host"] [data-testid="btn-clear-lyrics"] { order: -2; } [data-testid="notation-panel-host"] [data-testid="btn-note-names"] { order: -1; }`}</style>
        <div
          ref={setNotationPanelHost}
          onScroll={keepScrolledLeft}
          data-testid="notation-panel-host"
          style={{ display: isNotationPanelOpen ? 'block' : 'none', overflowY: 'auto', overflowX: 'hidden', padding: '6px', flex: 1, minHeight: 0 }}
        />
        {isNotationPanelOpen && (
          <div
            data-testid="notation-panel-resize"
            title={t('workspace.panelResize')}
            onPointerDown={startPanelResize}
            onDoubleClick={() => workspace.setPanelWidth(PANEL_WIDTH_PRESETS.medium)}
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              ...(workspace.panelSide === 'left' ? { right: 0 } : { left: 0 }),
              width: '6px',
              cursor: 'col-resize',
              zIndex: 2,
            }}
          />
        )}
      </aside>
  ) : null;

  return (
    <div
      className="notranslate"
      translate="no"
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100vh',
        width: '100vw',
        overflow: 'hidden',
        backgroundColor: '#f8fafc',
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".sfscore,.musicxml,.xml,.mxl,.abc,application/json"
        style={{ display: 'none' }}
        onChange={handleFileChange}
      />

      {statusToast && (
        <div
          role="status"
          aria-live="polite"
          data-testid="status-toast"
          style={{
            position: 'fixed',
            top: '48px',
            right: '16px',
            backgroundColor: statusToast.type === 'error' ? '#ef4444' : '#10b981',
            color: '#ffffff',
            padding: '8px 16px',
            borderRadius: '6px',
            fontSize: '0.875rem',
            boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
            zIndex: 9999,
          }}
        >
          {statusToast.message}
        </div>
      )}

      {workspace.focusMode && (
        <button
          type="button"
          data-testid="btn-focus-exit"
          title={t('workspace.focusExit')}
          onClick={(e) => {
            e.currentTarget.blur();
            workspace.toggleFocusMode();
          }}
          style={{
            position: 'fixed',
            top: '6px',
            right: '10px',
            zIndex: 50,
            padding: '0.2rem 0.6rem',
            fontSize: '0.75rem',
            borderRadius: '6px',
            border: '1px solid #cbd5e1',
            backgroundColor: 'rgba(255,255,255,0.9)',
            color: '#475569',
            cursor: 'pointer',
          }}
        >
          {t('workspace.focusExit')}
        </button>
      )}
      {!workspace.focusMode && (
      <Toolbar
        panelHost={showNotationPanel ? notationPanelHost : null}
        workspace={{
          layout: workspace.toolbarLayout,
          onChangeLayout: workspace.setToolbarLayout,
          workWidth: workspace.workWidth,
          onChangeWorkWidth: workspace.setWorkWidth,
          onToggleFocus: workspace.toggleFocusMode,
          onOpenShortcuts: () => setIsShortcutsOpen(true),
          panelWidth: workspace.panelWidth,
          onChangePanelWidth: workspace.setPanelWidth,
          panelSide: workspace.panelSide,
          onChangePanelSide: workspace.setPanelSide,
        }}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={handleUndo}
        onRedo={handleRedo}
        canResetOverride={hasSelectedOverride}
        onResetOverride={() => selectedEventId && clearEventOverride(selectedEventId)}
        canResetAllOverrides={hasAnyOverride}
        onResetAllOverrides={() => modalState.setIsResetAllConfirmOpen(true)}
        onOpenNewScore={() => {
          if (isDirty) {
            setPendingAction(() => () => modalState.setIsNewModalOpen(true));
            setIsUnsavedPromptOpen(true);
          } else {
            modalState.setIsNewModalOpen(true);
          }
        }}
        onOpen={handleOpenClick}
        onSave={() => handleSave(false)}
        onSaveAs={() => handleSave(true)}
        onOpenScoreInfo={modalState.handleOpenScoreInfo}
        onOpenAbout={() => setIsAboutOpen(true)}
        mode={mode}
        onChangeMode={setMode}
        activeVoiceIndex={cursor?.voiceIndex ?? 1}
        onSelectVoice={selectVoice}
        voicesWithContent={voicesWithContent}
        activeDuration={activeDuration}
        onChangeDuration={(d) => {
          setActiveDuration(d);
          setIsRestSelected(false);
        }}
        activeDots={activeDots}
        onToggleDot={toggleDot}
        activeTriplet={activeTriplet}
        onToggleTriplet={toggleTriplet}
        tupletRatio={tupletRatio}
        onChangeTupletRatio={setTupletRatio}
        isRestSelected={isRestSelected}
        onToggleRest={toggleRestSelected}
        isPlaying={isPlaying}
        isPaused={isPaused}
        onTogglePlay={handleTogglePlayValidated}
        onStop={handleStop}
        tempoBpm={score.measures[0]?.tempo?.bpm ?? 120}
        onChangeTempo={handleChangeTempo}
        volume={volume}
        isMuted={isMuted}
        onVolumeChange={handleVolumeChange}
        onToggleMute={handleToggleMute}
        previewSound={previewSound}
        onTogglePreviewSound={handleTogglePreviewSound}
        sound={soundSettings}
        midi={{ enabled: midiEnabled, status: midi.status, devices: midi.devices, onToggle: () => setMidiEnabled((v) => !v) }}
        mixerParts={mixerParts}
        mixerOpen={isMixerOpen}
        onToggleMixer={() => setIsMixerOpen((o) => !o)}
        mixer={mixer}
        onMixerChange={setMixer}
        practice={practice}
        onPracticeChange={setPractice}
        onInsertMeasure={insertNewMeasure}
        onDeleteMeasure={modalState.handleDeleteMeasureWithPrompt}
        activeDynamic={selectedEventInfo?.dynamic}
        onSelectDynamic={applyDynamic}
        activeArticulations={selectedEventInfo?.articulations}
        onToggleArticulation={applyArticulation}
        hasTie={Boolean(selectedEventInfo?.pitches.some((p) => p.tiedToNext))}
        onToggleTie={toggleTieSelection}
        hasSlur={selectedEventInfo?.hasSlur}
        onToggleSlur={applySlur}
        onCycleFermata={applyFermata}
        onToggleHairpin={applyHairpin}
        onToggleOttava={applyOttava}
        onToggleArpeggio={applyArpeggio}
        onToggleGlissando={applyGlissando}
        onToggleTrillLine={applyTrillLine}
        onToggleCourtesyAccidental={applyCourtesyAccidental}
        onApplyKoma={turkishTools ? applyKoma : undefined}
        komaSignSet={score.meta.signSet === 'folk' ? 'folk' : 'aeu'}
        onTogglePhraseMark={applyPhraseMark}
        onToggleOrnament={applyOrnament}
        onToggleBowing={applyBowing}
        activeBowing={selectedEventInfo?.event.kind === 'note' ? selectedEventInfo.event.bowing : undefined}
        onOpenTextMark={textMarkState.handleOpenTextMark}
        canOpenTextMark={Boolean(selectedEventInfo)}
        hasTextMarks={Boolean(selectedEventInfo?.event.texts?.length)}
        onOpenRehearsal={textMarkState.handleOpenRehearsal}
        hasRehearsal={Boolean(textMarkState.rehearsalMeasure?.rehearsal)}
        onOpenChordSymbol={chordState.handleOpenChord}
        canOpenChordSymbol={Boolean(selectedEventInfo)}
        hasChordSymbol={Boolean(selectedEventInfo?.event.chordSymbol)}
        onOpenFiguredBass={belowState.handleOpenFigured}
        canOpenFiguredBass={Boolean(selectedEventInfo)}
        hasFiguredBass={Boolean(selectedEventInfo?.event.figuredBass)}
        onTogglePedal={belowState.handleTogglePedal}
        canTogglePedal={belowState.canTogglePedal}
        pedalStyle={belowState.pedalStyle}
        onChangePedalStyle={belowState.changePedalStyle}
        onOpenFingering={chordState.handleOpenFingering}
        canOpenFingering={Boolean(selectedEventInfo?.isNote)}
        hasFingering={Boolean(selectedEventInfo?.pitches.some((p) => p.fingering !== undefined))}
        graceEntry={graceEntry}
        onToggleGraceEntry={toggleGraceEntry}
        onClearGraces={clearGraces}
        onClearNotations={clearNotations}
        onOpenClef={modalState.handleOpenClefModal}
        onOpenParts={() => modalState.setIsPartsModalOpen(true)}
        onOpenKeySig={modalState.handleOpenKeySigModal}
        onOpenTranspose={() => setIsTransposeOpen(true)}
        onOpenTimeSig={modalState.handleOpenTimeSigModal}
        onOpenTempo={modalState.handleOpenTempoModal}
        onOpenBarline={modalState.handleOpenBarlineModal}
        isRepeatStart={Boolean(
          (score.measures.find((m) => m.id === selectedEventInfo?.measureId) ?? score.measures[0])?.repeatStart
        )}
        onToggleRepeatStart={modalState.handleToggleRepeatStart}
        isRepeatEnd={Boolean(
          (score.measures.find((m) => m.id === selectedEventInfo?.measureId) ?? score.measures[0])?.repeatEnd
        )}
        onToggleRepeatEnd={modalState.handleToggleRepeatEnd}
        onSetNavigation={modalState.handleSetNavigation}
        onOpenPageSetup={() => modalState.setIsPageSetupOpen(true)}
        onPrint={() => setIsPrinting(true)}
        onOpenExport={() => setIsExportOpen(true)}
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
        isSystemBreak={Boolean(
          (score.measures.find((m) => m.id === selectedEventInfo?.measureId) ?? score.measures[0])?.systemBreakBefore
        )}
        onToggleSystemBreak={modalState.handleToggleSystemBreak}
        isPageBreak={Boolean(
          (score.measures.find((m) => m.id === selectedEventInfo?.measureId) ?? score.measures[0])?.pageBreakBefore
        )}
        onTogglePageBreak={modalState.handleTogglePageBreak}
        showNoteNames={Boolean(score.layoutSettings?.showNoteNames)}
        onToggleNoteNames={handleToggleNoteNames}
        onClearLyrics={handleClearLyrics}
      />
      )}

      <TwoVoiceTipBanner mode={mode} />

      <ErrorBoundary
        score={score}
        historyVersions={historyVersions}
        onRestoreAutosave={async (record) => {
          const target = record ?? (await loadAutosave());
          if (target?.score) {
            resetScore(target.score);
            markClean();
          }
        }}
      >
        {isPrinting && <PrintJob score={score} onDone={() => setIsPrinting(false)} />}
        <ImportReportModal issues={importIssues} onClose={() => setImportIssues(null)} />
        <ExportModal
          isOpen={isExportOpen}
          onClose={() => setIsExportOpen(false)}
          onChoose={(choice: ExportChoice) => {
            setIsExportOpen(false);
            if (choice === 'midi') {
              downloadFile(exportMidi(score), midiFileName(score), MIDI_MIME);
              return;
            }
            if (choice === 'wav' || choice === 'mp3') {
              // A range selection exports just that range; the mixer (mute, solo, volume) applies (M11-5).
              const range = selection?.kind === 'range' ? eventsInRange(score, selection) : [];
              const { triggers, totalSeconds } = audioTriggers(score, {
                mixer,
                ...(range.length >= 2 ? { fromEventId: range[0].id, toEventId: range[range.length - 1].id } : {}),
              });
              // The file is rendered with the chosen sounds (M13-4); the first time the SoundFont is loaded, which takes a few seconds.
              setStatusToast({ message: t('export.wavRendering'), type: 'success' });
              void renderExportAudio(triggers, totalSeconds, soundSettings?.source ?? { kind: 'builtin' }, indexedDbSoundFontStore)
                .then(({ channels, sampleRate, fellBack }) => {
                  if (choice === 'mp3') {
                    return encodeMp3(channels, sampleRate).then((bytes) => {
                      downloadFile(bytes, mp3FileName(score), MP3_MIME);
                      if (fellBack) setStatusToast({ message: t('export.wavFallback'), type: 'error' });
                    });
                  }
                  downloadFile(encodeWav(channels, sampleRate), wavFileName(score), WAV_MIME);
                  if (fellBack) setStatusToast({ message: t('export.wavFallback'), type: 'error' });
                  return undefined;
                })
                .catch((err: unknown) => {
                  console.error('Audio export failed:', err);
                  setStatusToast({ message: t(choice === 'mp3' ? 'export.mp3Failed' : 'export.wavFailed'), type: 'error' });
                });
              return;
            }
            if (choice === 'abc') {
              downloadFile(abcFileBytes(score), abcFileName(score), ABC_MIME);
              return;
            }
            void musicXmlFileBytes(score, choice)
              .then((bytes) => downloadFile(bytes, musicXmlFileName(score, choice), MUSICXML_MIME[choice]))
              .catch((err: unknown) => {
                console.error('Export failed:', err);
              });
          }}
        />
        <div style={{ display: 'flex', flex: 1, minHeight: 0, minWidth: 0 }}>
        {workspace.panelSide === 'left' && notationAside}
        <div style={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        {viewMode === 'page' ? (
          <PageView score={score} />
        ) : (
        <ScoreView
          maxSpaces={workWidthSpaces(score, workspace.workWidth)}
          score={score}
          selectedEventId={selectedEventId}
          onSelectEvent={selectEvent}
          selectedEventIds={selectedEventIds}
          selectedRange={selectedRange}
          onSelectRange={setRangeSelection}
          onExtendSelectionTo={extendSelectionTo}
          cursor={cursor}
          mode={mode}
          activeDuration={activeDuration}
          activeDots={activeDots}
          onSelectMeasure={setCursorToMeasure}
          onEnterPitchDirect={handleEnterPitchDirect}
          onApplyOverride={applyEventOverride}
          onChangePitch={handleChangePitch}
          onOpenScoreInfo={modalState.handleOpenScoreInfo}
          isPlaying={isPlaying}
          isPaused={isPaused}
          activePlaybackEventIds={activePlaybackEventIds}
          playbackSeconds={playbackSeconds}
          onPreviewPitches={handlePreviewPitches}
          onLayoutChange={handleLayoutChange}
          onHoverPitch={setHoverPitch}
          onHoverInfo={setHoverInfo}
          onDragStatus={setDragStatus}
        />
        )}
        </div>
        {workspace.panelSide === 'right' && notationAside}
        </div>
      </ErrorBoundary>

      <MixerDockLive
        open={isMixerOpen}
        parts={mixerParts}
        mixer={mixer}
        onMixerChange={setMixer}
        onPartSoundChange={handleChangePartSound}
        onPartDrumChange={handleChangePartDrum}
        onPartPanChange={handleChangePartPan}
        getLevels={getLevels}
        playing={isPlaying && !isPaused}
        metronome={{
          on: practice.metronome,
          level: practice.metronomeLevel ?? 1,
          onToggle: () => setPractice({ ...practice, metronome: !practice.metronome }),
          onLevelChange: (level) => setPractice({ ...practice, metronomeLevel: level }),
          soundLabel: mixerSoundLabels?.click,
        }}
        master={{ volume, muted: isMuted, onVolumeChange: handleVolumeChange, onToggleMute: handleToggleMute, soundLabel: mixerSoundLabels?.source }}
        onClose={() => setIsMixerOpen(false)}
      />

      {mode === 'lyrics' && (
        <LyricsEditorOverlay
          lyricsInputValue={lyricsInputValue}
          onLyricsChange={handleLyricsChange}
          onLyricsKeyDown={handleLyricsKeyDown}
          onLyricsPaste={handleLyricsPaste}
          onClose={() => setMode('select')}
          lyricsVerse={lyricsVerse}
          onVerseChange={setLyricsVerse}
          onNewVerse={handleNewVerse}
          canAddVerse={canAddLyricsVerse}
        />
      )}

      <StatusBar
        selection={selectedEventInfo}
        rangeInfo={rangeInfo}
        mode={mode}
        activeDuration={activeDuration}
        currentMeasureNumber={currentMeasureNumber}
        currentTick={cursor?.tick ?? 0}
        timeSig={score.measures[cursor ? score.measures.findIndex((m) => m.id === cursor.measureId) : 0]?.timeSig}
        rejectedMessage={rejectedError}
        hasOverride={hasSelectedOverride}
        override={selectedOverride}
        hoverPitch={hoverPitch}
        hoverInfo={hoverInfo}
        dragStatus={dragStatus}
        errorCount={errorCount}
        errorMessages={validationProblems.filter((p) => p.severity === 'error').map((p) => p.message)}
        warningCount={warningCount}
        voiceIndex={cursor?.voiceIndex ?? 1}
        staffInfo={staffPosition(score, cursor?.staffId)}
      />

      <TextMarkModal
        isOpen={textMarkState.isTextMarkOpen}
        onClose={() => textMarkState.setIsTextMarkOpen(false)}
        marks={textMarkState.textMarks}
        editIndex={textMarkState.textEditIndex}
        text={textMarkState.textInput}
        setText={textMarkState.setTextInput}
        style={textMarkState.textStyle}
        setStyle={textMarkState.setTextStyle}
        placement={textMarkState.textPlacement}
        setPlacement={textMarkState.setTextPlacement}
        onPickExpression={textMarkState.handlePickExpression}
        onSubmitForm={textMarkState.handleSubmitTextForm}
        onEditMark={textMarkState.handleEditTextMark}
        onRemoveMark={textMarkState.handleRemoveTextMark}
        onApply={textMarkState.handleApplyTextMark}
      />

      <ChordSymbolModal
        isOpen={chordState.isChordOpen}
        onClose={() => chordState.setIsChordOpen(false)}
        text={chordState.chordInput}
        setText={chordState.setChordInput}
        common={chordState.commonChords}
        hasSymbol={Boolean(selectedEventInfo?.event.chordSymbol)}
        onApply={chordState.handleApplyChord}
        onRemove={chordState.handleRemoveChord}
      />

      <FiguredBassModal
        isOpen={belowState.isFiguredOpen}
        onClose={() => belowState.setIsFiguredOpen(false)}
        text={belowState.figuredInput}
        setText={belowState.setFiguredInput}
        common={belowState.commonFigures}
        hasFigures={Boolean(selectedEventInfo?.event.figuredBass)}
        onApply={belowState.handleApplyFigured}
        onRemove={belowState.handleRemoveFigured}
      />

      <FingeringModal
        isOpen={chordState.isFingerOpen}
        onClose={() => chordState.setIsFingerOpen(false)}
        tones={(selectedEventInfo?.pitches ?? [])
          .map((p, index) => ({ index, label: formatPitchName(p, 'letter', 'en'), finger: chordState.fingers[index] }))
          .reverse()}
        onSetFinger={chordState.handleSetFinger}
        onApply={chordState.handleApplyFingering}
      />

      <AboutModal isOpen={isAboutOpen} onClose={() => setIsAboutOpen(false)} />
      <ShortcutsModal isOpen={isShortcutsOpen} onClose={() => setIsShortcutsOpen(false)} />
      <RehearsalModal
        isOpen={textMarkState.isRehearsalOpen}
        onClose={() => textMarkState.setIsRehearsalOpen(false)}
        measureNumber={Math.max(1, score.measures.findIndex((m) => m.id === textMarkState.rehearsalMeasure?.id) + 1)}
        text={textMarkState.rehearsalText}
        setText={textMarkState.setRehearsalText}
        hasMark={Boolean(textMarkState.rehearsalMeasure?.rehearsal)}
        onApply={textMarkState.handleApplyRehearsal}
        onRemove={textMarkState.handleRemoveRehearsal}
      />

      <TransposeModal
        isOpen={isTransposeOpen}
        onClose={() => setIsTransposeOpen(false)}
        score={score}
        onApply={(interval) => {
          executeCommand(transposeScore(interval));
          setIsTransposeOpen(false);
        }}
      />

      <AppModals
        score={score}
        canUndo={canUndo}
        selectedEventInfo={selectedEventInfo}
        handleCreateNewScore={modalState.handleCreateNewScore}
        isNewModalOpen={modalState.isNewModalOpen}
        setIsNewModalOpen={modalState.setIsNewModalOpen}
        isScoreInfoOpen={modalState.isScoreInfoOpen}
        setIsScoreInfoOpen={modalState.setIsScoreInfoOpen}
        isPageSetupOpen={modalState.isPageSetupOpen}
        setIsPageSetupOpen={modalState.setIsPageSetupOpen}
        pageSetup={pageSetupInForce}
        handleSavePageSetup={modalState.handleSavePageSetup}
        scoreTitleInput={modalState.scoreTitleInput}
        setScoreTitleInput={modalState.setScoreTitleInput}
        scoreSubtitleInput={modalState.scoreSubtitleInput}
        setScoreSubtitleInput={modalState.setScoreSubtitleInput}
        scoreComposerInput={modalState.scoreComposerInput}
        setScoreComposerInput={modalState.setScoreComposerInput}
        scoreArrangerInput={modalState.scoreArrangerInput}
        setScoreArrangerInput={modalState.setScoreArrangerInput}
        scoreTuningInput={modalState.scoreTuningInput}
        setScoreTuningInput={modalState.setScoreTuningInput}
        scoreSignSetFolkInput={modalState.scoreSignSetFolkInput}
        setScoreSignSetFolkInput={modalState.setScoreSignSetFolkInput}
        scoreKomaReminderInput={modalState.scoreKomaReminderInput}
        setScoreKomaReminderInput={modalState.setScoreKomaReminderInput}
        scoreMultiRestsInput={modalState.scoreMultiRestsInput}
        setScoreMultiRestsInput={modalState.setScoreMultiRestsInput}
        scoreNoteSpacingInput={modalState.scoreNoteSpacingInput}
        setScoreNoteSpacingInput={modalState.setScoreNoteSpacingInput}
        scoreTextFontInput={modalState.scoreTextFontInput}
        setScoreTextFontInput={modalState.setScoreTextFontInput}
        scoreBeamGroupingInput={modalState.scoreBeamGroupingInput}
        setScoreBeamGroupingInput={modalState.setScoreBeamGroupingInput}
        handleSaveScoreInfo={modalState.handleSaveScoreInfo}
        isPartsModalOpen={modalState.isPartsModalOpen}
        setIsPartsModalOpen={modalState.setIsPartsModalOpen}
        onPartsCommand={executeCommand}
        onExtractPart={handleExtractPart}
        isClefModalOpen={modalState.isClefModalOpen}
        setIsClefModalOpen={modalState.setIsClefModalOpen}
        clefInput={modalState.clefInput}
        setClefInput={modalState.setClefInput}
        clefScope={modalState.clefScope}
        setClefScope={modalState.handleSetClefScope}
        hasSelectedNote={selectedEventInfo !== null}
        handleApplyClef={modalState.handleApplyClef}
        isKeySigModalOpen={modalState.isKeySigModalOpen}
        setIsKeySigModalOpen={modalState.setIsKeySigModalOpen}
        keySigInput={modalState.keySigInput}
        setKeySigInput={modalState.setKeySigInput}
        makamInput={modalState.makamInput}
        setMakamInput={modalState.setMakamInput}
        keySigScope={modalState.keySigScope}
        setKeySigScope={modalState.setKeySigScope}
        handleApplyKeySig={modalState.handleApplyKeySig}
        isTimeSigModalOpen={modalState.isTimeSigModalOpen}
        setIsTimeSigModalOpen={modalState.setIsTimeSigModalOpen}
        timeSigStrInput={modalState.timeSigStrInput}
        setTimeSigStrInput={modalState.setTimeSigStrInput}
        timeSigScope={modalState.timeSigScope}
        setTimeSigScope={modalState.setTimeSigScope}
        handleApplyTimeSig={modalState.handleApplyTimeSig}
        isTempoModalOpen={modalState.isTempoModalOpen}
        setIsTempoModalOpen={modalState.setIsTempoModalOpen}
        tempoBpmInput={modalState.tempoBpmInput}
        setTempoBpmInput={modalState.setTempoBpmInput}
        tempoBeatUnitInput={modalState.tempoBeatUnitInput}
        setTempoBeatUnitInput={modalState.setTempoBeatUnitInput}
        tempoTextInput={modalState.tempoTextInput}
        setTempoTextInput={modalState.setTempoTextInput}
        tempoHideMetronomeInput={modalState.tempoHideMetronomeInput}
        setTempoHideMetronomeInput={modalState.setTempoHideMetronomeInput}
        handleApplyTempo={modalState.handleApplyTempo}
        isBarlineModalOpen={modalState.isBarlineModalOpen}
        setIsBarlineModalOpen={modalState.setIsBarlineModalOpen}
        barlineInput={modalState.barlineInput}
        setBarlineInput={modalState.setBarlineInput}
        isRepeatStartInput={modalState.isRepeatStartInput}
        setIsRepeatStartInput={modalState.setIsRepeatStartInput}
        isRepeatEndInput={modalState.isRepeatEndInput}
        setIsRepeatEndInput={modalState.setIsRepeatEndInput}
        isPickupBarline={modalState.isPickupBarline}
        setIsPickupBarline={modalState.setIsPickupBarline}
        pickupTicksInput={modalState.pickupTicksInput}
        setPickupTicksInput={modalState.setPickupTicksInput}
        handleApplyBarline={modalState.handleApplyBarline}
        isDeleteMeasurePromptOpen={modalState.isDeleteMeasurePromptOpen}
        setIsDeleteMeasurePromptOpen={modalState.setIsDeleteMeasurePromptOpen}
        pendingDeleteMeasureIdx={modalState.pendingDeleteMeasureIdx}
        setPendingDeleteMeasureIdx={modalState.setPendingDeleteMeasureIdx}
        confirmDeleteMeasure={confirmDeleteMeasure}
        isResetAllConfirmOpen={modalState.isResetAllConfirmOpen}
        setIsResetAllConfirmOpen={modalState.setIsResetAllConfirmOpen}
        clearAllEventOverrides={clearAllEventOverrides}
        isUnsavedPromptOpen={isUnsavedPromptOpen}
        setIsUnsavedPromptOpen={setIsUnsavedPromptOpen}
        pendingAction={pendingAction}
        setPendingAction={setPendingAction}
        isRestorePromptOpen={isRestorePromptOpen}
        setIsRestorePromptOpen={setIsRestorePromptOpen}
        restoreData={restoreData}
        setRestoreData={setRestoreData}
        historyVersions={historyVersions}
        onSelectHistoryVersion={handleSelectHistoryVersion}
        resetScore={resetScore}
        markClean={markClean}
        clearAutosave={clearAutosave}
        setStatusToast={setStatusToast}
        isDiagnosticsOpen={isDiagnosticsOpen}
        setIsDiagnosticsOpen={setIsDiagnosticsOpen}
        perfSamples={perfSamples}
      />
    </div>
  );
};

const App: React.FC = () => {
  return (
    <I18nProvider>
      <EditorShell />
    </I18nProvider>
  );
};
export default App;
