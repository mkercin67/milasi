// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Main application toolbar containing score management, explicit 3-mode segmented control,
 * duration palette, position reset actions, zoom selector, and localization controls.
 */

import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import type { KomaAction, SignSet } from '../turkish/koma';
import {
  ArticulationType,
  BaseDurationType,
  DynamicType,
  GraceKind,
  HairpinType,
  OttavaType,
  JumpType,
  ArpeggioType,
  GlissandoType,
  BowingType,
  OrnamentType,
  PedalStyle,
  PhraseMark,
} from '../core/model';
import { EditorMode } from './keymap';
import { ToolbarFileHistory } from './toolbar/ToolbarFileHistory';
import { ToolbarPlayback } from './toolbar/ToolbarPlayback';
import type { PracticeSettings } from './toolbar/PracticePanel';
import type { MixerPart } from './toolbar/MixerPanel';
import type { MixerState } from '../playback/mixer';
import { ToolbarModePalette } from './toolbar/ToolbarModePalette';
import { ToolbarVoiceSelector } from './toolbar/ToolbarVoiceSelector';
import { ToolbarNotations } from './toolbar/ToolbarNotations';
import { SoundSettings } from './toolbar/SoundSettings';
import { MidiButton, ToolbarSettings, type MidiToolbarProps, type ViewMode, type WorkspaceToolbarProps } from './toolbar/ToolbarSettings';
import { BRAND, BRAND_SOFT } from './brand';
import { useI18n } from './i18n';
import type { SoundSettingsProps } from './toolbar/SoundSettings';

export interface ToolbarProps {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  canResetOverride?: boolean;
  onResetOverride?: () => void;
  canResetAllOverrides?: boolean;
  onResetAllOverrides?: () => void;
  onOpenNewScore: () => void;
  onOpen?: () => void;
  onSave?: () => void;
  onSaveAs?: () => void;
  onOpenScoreInfo?: () => void;
  onOpenAbout?: () => void;
  onInsertMeasure?: () => void;
  onDeleteMeasure?: () => void;
  mode: EditorMode;
  onChangeMode: (mode: EditorMode) => void;
  activeDuration: BaseDurationType;
  onChangeDuration: (d: BaseDurationType) => void;
  activeDots: number;
  onToggleDot: () => void;
  activeTriplet?: boolean;
  onToggleTriplet?: () => void;
  tupletRatio?: { actual: number; normal: number };
  onChangeTupletRatio?: (ratio: { actual: number; normal: number }) => void;
  isRestSelected: boolean;
  onToggleRest: () => void;
  // Multi-voice selector (M7a-4)
  activeVoiceIndex?: 1 | 2 | 3 | 4;
  onSelectVoice?: (voiceIndex: 1 | 2 | 3 | 4) => void;
  voicesWithContent?: Set<number> | number[];
  // Playback transport controls
  isPlaying?: boolean;
  isPaused?: boolean;
  onTogglePlay?: () => void;
  onStop?: () => void;
  tempoBpm?: number;
  onChangeTempo?: (bpm: number) => void;
  volume?: number;
  isMuted?: boolean;
  onVolumeChange?: (vol: number) => void;
  onToggleMute?: () => void;
  previewSound?: boolean;
  onTogglePreviewSound?: () => void;
  mixerParts?: MixerPart[];
  mixer?: MixerState;
  onMixerChange?: (next: MixerState) => void;
  /** Chooses the General MIDI sound of a part (0..127); undefined goes back to the automatic one (M13-3b). */
  mixerOpen?: boolean;
  onToggleMixer?: () => void;
  practice?: PracticeSettings;
  onPracticeChange?: (next: PracticeSettings) => void;
  // M6b Notations
  activeDynamic?: string | null;
  onSelectDynamic?: (dynamic: DynamicType | null) => void;
  activeArticulations?: string[];
  onToggleArticulation?: (art: ArticulationType) => void;
  hasTie?: boolean;
  onToggleTie?: () => void;
  hasSlur?: boolean;
  onToggleSlur?: () => void;
  onCycleFermata?: () => void;
  onToggleHairpin?: (type: HairpinType) => void;
  onToggleOttava?: (type: OttavaType) => void;
  onToggleArpeggio?: (type: ArpeggioType) => void;
  onToggleGlissando?: (type: GlissandoType) => void;
  onToggleTrillLine?: () => void;
  onToggleCourtesyAccidental?: () => void;
  /** The Turkish koma signs (M15-2); absent while the Turkish music tools are off. */
  onApplyKoma?: KomaAction;
  komaSignSet?: SignSet;
  onTogglePhraseMark?: (mark: PhraseMark) => void;
  onToggleOrnament?: (ornament: OrnamentType) => void;
  onToggleBowing?: (bowing: BowingType) => void;
  activeBowing?: BowingType;
  onOpenTextMark?: () => void;
  canOpenTextMark?: boolean;
  hasTextMarks?: boolean;
  onOpenRehearsal?: () => void;
  hasRehearsal?: boolean;
  onOpenChordSymbol?: () => void;
  canOpenChordSymbol?: boolean;
  hasChordSymbol?: boolean;
  onOpenFiguredBass?: () => void;
  canOpenFiguredBass?: boolean;
  hasFiguredBass?: boolean;
  onTogglePedal?: () => void;
  canTogglePedal?: boolean;
  pedalStyle?: PedalStyle;
  onChangePedalStyle?: (style: PedalStyle) => void;
  onOpenFingering?: () => void;
  canOpenFingering?: boolean;
  hasFingering?: boolean;
  graceEntry?: GraceKind | null;
  onToggleGraceEntry?: (kind: GraceKind) => void;
  onClearGraces?: () => void;
  onClearNotations?: () => void;
  // M6c Structure Modals
  onOpenClef?: () => void;
  onOpenParts?: () => void;
  onOpenKeySig?: () => void;
  onOpenTranspose?: () => void;
  onOpenTimeSig?: () => void;
  onOpenTempo?: () => void;
  onOpenBarline?: () => void;
  isRepeatStart?: boolean;
  onToggleRepeatStart?: () => void;
  onSetNavigation?: (key: 'segno' | 'coda' | 'fine' | 'toCoda' | JumpType | 'clear') => void;
  isRepeatEnd?: boolean;
  onToggleRepeatEnd?: () => void;
  onOpenPageSetup?: () => void;
  onPrint?: () => void;
  onOpenExport?: () => void;
  viewMode?: ViewMode;
  onChangeViewMode?: (mode: ViewMode) => void;
  sound?: SoundSettingsProps;
  midi?: MidiToolbarProps;
  isSystemBreak?: boolean;
  onToggleSystemBreak?: () => void;
  isPageBreak?: boolean;
  onTogglePageBreak?: () => void;
  showNoteNames?: boolean;
  onToggleNoteNames?: () => void;
  onClearLyrics?: () => void;
  /** The workspace choices (M31): toolbar layout, work width, focus mode, shortcut guide. */
  workspace?: WorkspaceToolbarProps;
  /** Where the notation buttons are drawn in the side panel layout (M31); the panel is an element of the page. */
  panelHost?: HTMLElement | null;
}

const PANEL_SECTION_LABEL: React.CSSProperties = {
  fontSize: '0.7rem',
  fontWeight: 700,
  letterSpacing: '0.04em',
  textTransform: 'uppercase',
  color: '#64748b',
  margin: '0 0 2px 2px',
};

const ROW_BUTTON: React.CSSProperties = {
  padding: '0.4rem 0.7rem',
  fontSize: '0.85rem',
  fontWeight: 600,
  color: '#334155',
  backgroundColor: '#ffffff',
  border: '1px solid #cbd5e1',
  borderRadius: '6px',
  cursor: 'pointer',
};

/** A quiet button of the top bar (M32): no frame until the pointer is on it; the open one gets the soft signature tint. */
const QUIET_BUTTON: React.CSSProperties = {
  ...ROW_BUTTON,
  fontWeight: 500,
  color: '#475569',
  backgroundColor: 'transparent',
  border: '1px solid transparent',
};

type ToolbarTab = 'file' | 'play' | 'enter' | 'notate';
const TOOLBAR_TABS: ToolbarTab[] = ['file', 'play', 'enter', 'notate'];

export const Toolbar: React.FC<ToolbarProps> = ({
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  canResetOverride = false,
  onResetOverride,
  canResetAllOverrides = false,
  onResetAllOverrides,
  onOpenNewScore,
  onOpen,
  onSave,
  onSaveAs,
  onOpenScoreInfo,
  onOpenAbout,
  onInsertMeasure,
  onDeleteMeasure,
  mode,
  onChangeMode,
  activeDuration,
  onChangeDuration,
  activeDots,
  onToggleDot,
  activeTriplet = false,
  onToggleTriplet,
  tupletRatio,
  onChangeTupletRatio,
  isRestSelected,
  onToggleRest,
  activeVoiceIndex = 1,
  onSelectVoice,
  voicesWithContent = [],
  isPlaying = false,
  isPaused = false,
  onTogglePlay,
  onStop,
  tempoBpm = 120,
  onChangeTempo,
  volume = 0.8,
  isMuted = false,
  onVolumeChange,
  onToggleMute,
  previewSound = true,
  onTogglePreviewSound,
  mixerParts,
  mixer,
  onMixerChange,
  mixerOpen,
  onToggleMixer,
  practice,
  onPracticeChange,
  activeDynamic = null,
  onSelectDynamic,
  activeArticulations = [],
  onToggleArticulation,
  hasTie = false,
  onToggleTie,
  hasSlur = false,
  onToggleSlur,
  onCycleFermata,
  onToggleHairpin,
  onToggleOttava,
  onToggleArpeggio,
  onToggleGlissando,
  onToggleTrillLine,
  onToggleCourtesyAccidental,
  onApplyKoma,
  komaSignSet,
  onTogglePhraseMark,
  onToggleOrnament,
  onToggleBowing,
  activeBowing,
  onOpenTextMark,
  canOpenTextMark,
  hasTextMarks,
  onOpenRehearsal,
  hasRehearsal,
  onOpenChordSymbol,
  canOpenChordSymbol,
  hasChordSymbol,
  onOpenFiguredBass,
  canOpenFiguredBass,
  hasFiguredBass,
  onTogglePedal,
  canTogglePedal,
  pedalStyle,
  onChangePedalStyle,
  onOpenFingering,
  canOpenFingering,
  hasFingering,
  graceEntry,
  onToggleGraceEntry,
  onClearGraces,
  onClearNotations,
  onOpenClef,
  onOpenParts,
  onOpenKeySig,
  onOpenTranspose,
  onOpenTimeSig,
  onOpenTempo,
  onOpenBarline,
  isRepeatStart = false,
  onToggleRepeatStart,
  onSetNavigation,
  isRepeatEnd = false,
  onToggleRepeatEnd,
  onOpenPageSetup,
  onPrint,
  onOpenExport,
  viewMode,
  onChangeViewMode,
  sound,
  midi,
  isSystemBreak,
  onToggleSystemBreak,
  isPageBreak,
  onTogglePageBreak,
  showNoteNames,
  onToggleNoteNames,
  onClearLyrics,
  workspace,
  panelHost,
}) => {
  if (typeof window !== 'undefined') {
    const w = window as unknown as { __componentRenders?: Record<string, number> };
    if (!w.__componentRenders) w.__componentRenders = {};
    w.__componentRenders.Toolbar = (w.__componentRenders.Toolbar || 0) + 1;
  }
  const handleButtonClick = (cb: () => void) => (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    cb();
  };

  const { t } = useI18n();
  const [tab, setTab] = useState<ToolbarTab>('file');
  const [panelTab, setPanelTab] = useState<'notate' | 'structure'>('notate');
  const [panelRow, setPanelRow] = useState<'play' | 'settings' | null>(null);
  const fileEl = (
    <ToolbarFileHistory
        onOpenNewScore={onOpenNewScore}
        onOpen={onOpen}
        onSave={onSave}
        onSaveAs={onSaveAs}
        onOpenScoreInfo={onOpenScoreInfo}
        onOpenAbout={onOpenAbout}
        onOpenClef={onOpenClef}
        onOpenParts={onOpenParts}
        onOpenKeySig={onOpenKeySig}
        onOpenTranspose={onOpenTranspose}
        onOpenTimeSig={onOpenTimeSig}
        onOpenTempo={onOpenTempo}
        onOpenBarline={onOpenBarline}
        isRepeatStart={isRepeatStart}
        onToggleRepeatStart={onToggleRepeatStart}
        onSetNavigation={onSetNavigation}
        isRepeatEnd={isRepeatEnd}
        onToggleRepeatEnd={onToggleRepeatEnd}
        onOpenPageSetup={onOpenPageSetup}
        onPrint={onPrint}
        onOpenExport={onOpenExport}
        isSystemBreak={isSystemBreak}
        onToggleSystemBreak={onToggleSystemBreak}
        isPageBreak={isPageBreak}
        onTogglePageBreak={onTogglePageBreak}
        onInsertMeasure={onInsertMeasure}
        onDeleteMeasure={onDeleteMeasure}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={onUndo}
        onRedo={onRedo}
        mode={mode}
        canResetOverride={canResetOverride}
        onResetOverride={onResetOverride}
        canResetAllOverrides={canResetAllOverrides}
        onResetAllOverrides={onResetAllOverrides}
        handleButtonClick={handleButtonClick}
      />
  );
  const fileRestEl = (
    <ToolbarFileHistory
      part="rest"
      grouped={workspace?.layout === 'panel'}
        onOpenNewScore={onOpenNewScore}
        onOpen={onOpen}
        onSave={onSave}
        onSaveAs={onSaveAs}
        onOpenScoreInfo={onOpenScoreInfo}
        onOpenAbout={onOpenAbout}
        onOpenClef={onOpenClef}
        onOpenParts={onOpenParts}
        onOpenKeySig={onOpenKeySig}
        onOpenTranspose={onOpenTranspose}
        onOpenTimeSig={onOpenTimeSig}
        onOpenTempo={onOpenTempo}
        onOpenBarline={onOpenBarline}
        isRepeatStart={isRepeatStart}
        onToggleRepeatStart={onToggleRepeatStart}
        onSetNavigation={onSetNavigation}
        isRepeatEnd={isRepeatEnd}
        onToggleRepeatEnd={onToggleRepeatEnd}
        onOpenPageSetup={onOpenPageSetup}
        onPrint={onPrint}
        onOpenExport={onOpenExport}
        isSystemBreak={isSystemBreak}
        onToggleSystemBreak={onToggleSystemBreak}
        isPageBreak={isPageBreak}
        onTogglePageBreak={onTogglePageBreak}
        onInsertMeasure={onInsertMeasure}
        onDeleteMeasure={onDeleteMeasure}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={onUndo}
        onRedo={onRedo}
        mode={mode}
        canResetOverride={canResetOverride}
        onResetOverride={onResetOverride}
        canResetAllOverrides={canResetAllOverrides}
        onResetAllOverrides={onResetAllOverrides}
        handleButtonClick={handleButtonClick}
      />
  );
  const fileStartEl = (
    <ToolbarFileHistory
      part="start"
        onOpenNewScore={onOpenNewScore}
        onOpen={onOpen}
        onSave={onSave}
        onSaveAs={onSaveAs}
        onOpenScoreInfo={onOpenScoreInfo}
        onOpenAbout={onOpenAbout}
        onOpenClef={onOpenClef}
        onOpenParts={onOpenParts}
        onOpenKeySig={onOpenKeySig}
        onOpenTranspose={onOpenTranspose}
        onOpenTimeSig={onOpenTimeSig}
        onOpenTempo={onOpenTempo}
        onOpenBarline={onOpenBarline}
        isRepeatStart={isRepeatStart}
        onToggleRepeatStart={onToggleRepeatStart}
        onSetNavigation={onSetNavigation}
        isRepeatEnd={isRepeatEnd}
        onToggleRepeatEnd={onToggleRepeatEnd}
        onOpenPageSetup={onOpenPageSetup}
        onPrint={onPrint}
        onOpenExport={onOpenExport}
        isSystemBreak={isSystemBreak}
        onToggleSystemBreak={onToggleSystemBreak}
        isPageBreak={isPageBreak}
        onTogglePageBreak={onTogglePageBreak}
        onInsertMeasure={onInsertMeasure}
        onDeleteMeasure={onDeleteMeasure}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={onUndo}
        onRedo={onRedo}
        mode={mode}
        canResetOverride={canResetOverride}
        onResetOverride={onResetOverride}
        canResetAllOverrides={canResetAllOverrides}
        onResetAllOverrides={onResetAllOverrides}
        handleButtonClick={handleButtonClick}
      />
  );
  const playEl = (
    <ToolbarPlayback
          isPlaying={isPlaying}
          isPaused={isPaused}
          onTogglePlay={onTogglePlay}
          onStop={onStop}
          tempoBpm={tempoBpm}
          onChangeTempo={onChangeTempo}
          volume={volume}
          isMuted={isMuted}
          onVolumeChange={onVolumeChange}
          onToggleMute={onToggleMute}
          previewSound={previewSound}
          onTogglePreviewSound={onTogglePreviewSound}
          soundLoading={sound?.status.phase === 'loading' ? { progress: sound.status.progress } : undefined}
          mixerParts={mixerParts}
          mixer={mixer}
          onMixerChange={onMixerChange}
          mixerOpen={mixerOpen}
          onToggleMixer={onToggleMixer}
          practice={practice}
          onPracticeChange={onPracticeChange}
          handleButtonClick={handleButtonClick}
        />
  );
  const paletteFor = (part: 'all' | 'mode' | 'duration') => (
    <ToolbarModePalette
      part={part}
          mode={mode}
          onChangeMode={onChangeMode}
          activeDuration={activeDuration}
          onChangeDuration={onChangeDuration}
          activeDots={activeDots}
          onToggleDot={onToggleDot}
          activeTriplet={activeTriplet}
          onToggleTriplet={onToggleTriplet}
          tupletRatio={tupletRatio}
          onChangeTupletRatio={onChangeTupletRatio}
          isRestSelected={isRestSelected}
          onToggleRest={onToggleRest}
          handleButtonClick={handleButtonClick}
        />
  );
  const voiceEl = (
    <ToolbarVoiceSelector
          mode={mode}
          activeVoiceIndex={activeVoiceIndex}
          onSelectVoice={onSelectVoice ?? (() => {})}
          voicesWithContent={voicesWithContent}
          handleButtonClick={handleButtonClick}
        />
  );
  const enterEl = (
    <>
      {paletteFor('all')}
      {voiceEl}
    </>
  );
  const notateEl = (
    <ToolbarNotations
          activeDynamic={activeDynamic}
          onSelectDynamic={onSelectDynamic}
          activeArticulations={activeArticulations}
          onToggleArticulation={onToggleArticulation}
          hasTie={hasTie}
          onToggleTie={onToggleTie}
          hasSlur={hasSlur}
          onToggleSlur={onToggleSlur}
          onCycleFermata={onCycleFermata}
          onToggleHairpin={onToggleHairpin}
          onToggleOttava={onToggleOttava}
          onToggleArpeggio={onToggleArpeggio}
          onToggleGlissando={onToggleGlissando}
          onToggleTrillLine={onToggleTrillLine}
          onToggleCourtesyAccidental={onToggleCourtesyAccidental}
          onApplyKoma={onApplyKoma}
          komaSignSet={komaSignSet}
          onTogglePhraseMark={onTogglePhraseMark}
          onToggleOrnament={onToggleOrnament}
          onToggleBowing={onToggleBowing}
          activeBowing={activeBowing}
          onOpenTextMark={onOpenTextMark}
          canOpenTextMark={canOpenTextMark}
          hasTextMarks={hasTextMarks}
          onOpenRehearsal={onOpenRehearsal}
          hasRehearsal={hasRehearsal}
          onOpenChordSymbol={onOpenChordSymbol}
          canOpenChordSymbol={canOpenChordSymbol}
          hasChordSymbol={hasChordSymbol}
          onOpenFiguredBass={onOpenFiguredBass}
          canOpenFiguredBass={canOpenFiguredBass}
          hasFiguredBass={hasFiguredBass}
          onTogglePedal={onTogglePedal}
          canTogglePedal={canTogglePedal}
          pedalStyle={pedalStyle}
          onChangePedalStyle={onChangePedalStyle}
          onOpenFingering={onOpenFingering}
          canOpenFingering={canOpenFingering}
          hasFingering={hasFingering}
          graceEntry={graceEntry}
          onToggleGraceEntry={onToggleGraceEntry}
          onClearGraces={onClearGraces}
          onClearNotations={onClearNotations}
          showNoteNames={showNoteNames}
          onToggleNoteNames={onToggleNoteNames}
          onClearLyrics={onClearLyrics}
          handleButtonClick={handleButtonClick}
          grouped={workspace?.layout === 'panel'}
        />
  );
  const settingsEl = <ToolbarSettings viewMode={viewMode} onChangeViewMode={onChangeViewMode} sound={sound} midi={midi} workspace={workspace} />;
  // Tabbed layout: the sound choice belongs to playback and the MIDI keyboard to note entry
  const tabSettingsEl = <ToolbarSettings viewMode={viewMode} onChangeViewMode={onChangeViewMode} workspace={workspace} />;
  const headerStyle: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '0.6rem 1.25rem',
    backgroundColor: '#ffffff',
    borderBottom: '1px solid #e2e8f0',
    boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
    fontFamily: 'system-ui, -apple-system, sans-serif',
    flexWrap: 'wrap',
    gap: '0.75rem',
  };

  const layout = workspace?.layout;
  if (layout === 'panel') {
    // Side panel layout: the file buttons and the playback share the first row; the panel (drawn by the page) holds the rest
    return (
      <header data-testid="toolbar-panel" style={{ ...headerStyle, flexDirection: 'column', alignItems: 'stretch' }}>
        <style>{`[data-testid="toolbar-panel"] button, [data-testid="toolbar-panel"] label { white-space: nowrap; }`}</style>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem 1rem', flexWrap: 'wrap' }}>
          {fileStartEl}
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
            <button
              type="button"
              data-testid="btn-panel-play"
              title={`${isPlaying ? t('toolbar.pause') : t('toolbar.play')} (Space)`}
              onClick={handleButtonClick(() => onTogglePlay?.())}
              style={{ ...ROW_BUTTON, color: '#ffffff', backgroundColor: isPlaying ? '#16a34a' : BRAND, border: `1px solid ${isPlaying ? '#15803d' : BRAND}` }}
            >
              {isPlaying ? '⏸' : '▶'}
            </button>
            <button
              type="button"
              data-testid="btn-panel-stop"
              title={`${t('toolbar.stop')} (Esc)`}
              onClick={handleButtonClick(() => onStop?.())}
              style={ROW_BUTTON}
            >
              ⏹
            </button>
            <button
              type="button"
              data-testid="btn-panel-row-play"
              aria-pressed={panelRow === 'play'}
              onClick={handleButtonClick(() => setPanelRow(panelRow === 'play' ? null : 'play'))}
              style={panelRow === 'play' ? { ...QUIET_BUTTON, color: BRAND, backgroundColor: BRAND_SOFT, borderColor: BRAND } : QUIET_BUTTON}
            >
              {t('workspace.playOptions')}
            </button>
            <button
              type="button"
              data-testid="btn-panel-row-settings"
              aria-pressed={panelRow === 'settings'}
              onClick={handleButtonClick(() => setPanelRow(panelRow === 'settings' ? null : 'settings'))}
              style={panelRow === 'settings' ? { ...QUIET_BUTTON, color: BRAND, backgroundColor: BRAND_SOFT, borderColor: BRAND } : QUIET_BUTTON}
            >
              {t('workspace.settings')}
            </button>
          </div>
        </div>
        {panelRow === 'play' && (
          <div data-testid="panel-row-play" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            {playEl}
          </div>
        )}
        {panelRow === 'settings' && (
          <div data-testid="panel-row-settings" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <ToolbarSettings viewMode={viewMode} onChangeViewMode={onChangeViewMode} sound={sound} workspace={workspace} />
          </div>
        )}
        {panelHost
          ? createPortal(
              <>
                <div data-testid="panel-entry" style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '8px' }}>
                  <section data-panel-section="mode">
                    <div style={PANEL_SECTION_LABEL}>{t('workspace.sectionMode')}</div>
                    {paletteFor('mode')}
                  </section>
                  <section data-panel-section="duration">
                    <div style={PANEL_SECTION_LABEL}>{t('workspace.sectionDuration')}</div>
                    {paletteFor('duration')}
                  </section>
                  <section data-panel-section="voice">
                    <div style={PANEL_SECTION_LABEL}>{t('workspace.sectionVoice')}</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                      {voiceEl}
                      {midi && <MidiButton midi={midi} />}
                    </div>
                  </section>
                </div>
                <div role="tablist" style={{ display: 'flex', gap: '0.25rem', marginBottom: '6px' }}>
                  {(['notate', 'structure'] as const).map((id) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      data-testid={`panel-tab-${id}`}
                      aria-selected={panelTab === id}
                      onClick={handleButtonClick(() => setPanelTab(id))}
                      style={{
                        padding: '0.25rem 0.7rem',
                        fontSize: '0.8rem',
                        borderRadius: '6px 6px 0 0',
                        border: '1px solid #cbd5e1',
                        borderBottom: panelTab === id ? `2px solid ${BRAND}` : '1px solid #cbd5e1',
                        backgroundColor: panelTab === id ? '#dbeafe' : '#ffffff',
                        color: '#334155',
                        cursor: 'pointer',
                      }}
                    >
                      {t(id === 'notate' ? 'toolbar.tab.notate' : 'toolbar.tab.file')}
                    </button>
                  ))}
                </div>
                {panelTab === 'notate' ? notateEl : <div data-testid="panel-structure">{fileRestEl}</div>}
              </>,
              panelHost
            )
          : null}
      </header>
    );
  }

  if (layout === 'tabs') {
    const tabIds = TOOLBAR_TABS;
    const shown: ToolbarTab = tab;
    const content =
      shown === 'file' ? (
        fileRestEl
      ) : shown === 'play' ? (
        <>
          {playEl}
          {sound && <SoundSettings {...sound} />}
        </>
      ) : shown === 'enter' ? (
        <>
          {enterEl}
          {midi && <MidiButton midi={midi} />}
        </>
      ) : (
        notateEl
      );
    return (
      <header data-testid="toolbar-tabs" style={{ ...headerStyle, flexDirection: 'column', alignItems: 'stretch' }}>
        {fileStartEl}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div role="tablist" style={{ display: 'flex', gap: '0.25rem' }}>
            {tabIds.map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                data-testid={`toolbar-tab-${id}`}
                aria-selected={shown === id}
                onClick={handleButtonClick(() => setTab(id))}
                style={{
                  padding: '0.3rem 0.8rem',
                  fontSize: '0.85rem',
                  borderRadius: '6px 6px 0 0',
                  border: '1px solid #cbd5e1',
                  borderBottom: shown === id ? `2px solid ${BRAND}` : '1px solid #cbd5e1',
                  backgroundColor: shown === id ? '#dbeafe' : '#ffffff',
                  color: '#334155',
                  cursor: 'pointer',
                }}
              >
                {t(`toolbar.tab.${id}`)}
              </button>
            ))}
          </div>
          {tabSettingsEl}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>{content}</div>

      </header>
    );
  }

  return (
    <header style={headerStyle}>
      {fileEl}

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
        {playEl}

        <div style={{ width: '1px', height: '22px', backgroundColor: '#e2e8f0', margin: '0 0.2rem' }} />

        {enterEl}

        {notateEl}
      </div>

      {settingsEl}
    </header>
  );
};
