// SPDX-License-Identifier: GPL-3.0-or-later
import React from 'react';
import { Language, NoteNameStyle, useI18n } from '../i18n';
import { MEASURES_PER_LINE_CHOICES } from '../i18n/context';
import { SoundSettings, type SoundSettingsProps } from './SoundSettings';
import { PANEL_WIDTH_PRESETS, parsePanelSide, parseToolbarLayout, type PanelSide, type ToolbarLayout } from '../app/useWorkspace';

export type ViewMode = 'continuous' | 'page';

export interface ToolbarSettingsProps {
  viewMode?: ViewMode;
  onChangeViewMode?: (mode: ViewMode) => void;
  /** The sound choice (M13-3); absent when the app runs with a fake engine. */
  sound?: SoundSettingsProps;
  /** MIDI keyboard input (M28); absent: no button. */
  midi?: MidiToolbarProps;
  /** Workspace choices (M31); absent: no controls. */
  workspace?: WorkspaceToolbarProps;
}

/** The workspace choices (M31). */
export interface WorkspaceToolbarProps {
  layout: ToolbarLayout;
  onChangeLayout: (layout: ToolbarLayout) => void;
  workWidth: 'wide' | 'a4';
  onChangeWorkWidth: (width: 'wide' | 'a4') => void;
  onToggleFocus: () => void;
  onOpenShortcuts: () => void;
  /** Side panel choices (shown only in the side panel layout). */
  panelWidth: number;
  onChangePanelWidth: (width: number) => void;
  panelSide: PanelSide;
  onChangePanelSide: (side: PanelSide) => void;
}

export interface MidiToolbarProps {
  enabled: boolean;
  status: 'off' | 'unsupported' | 'denied' | 'on';
  devices: string[];
  onToggle: () => void;
}

/** The MIDI keyboard button (M28); in the tabbed toolbar it sits in the note entry tab (M31). */
export const MidiButton: React.FC<{ midi: MidiToolbarProps }> = ({ midi }) => {
  const { t } = useI18n();
  return (
    <button
      type="button"
      data-testid="btn-midi-input"
      aria-pressed={midi.enabled}
      title={t(`toolbar.midi.title.${midi.status}`)}
      onClick={midi.onToggle}
      style={{
        padding: '0.35rem 0.6rem',
        fontSize: '0.825rem',
        borderRadius: '6px',
        border: midi.enabled ? '1px solid #2563eb' : '1px solid #cbd5e1',
        backgroundColor: midi.enabled ? '#dbeafe' : '#ffffff',
        color: midi.status === 'unsupported' || midi.status === 'denied' ? '#b91c1c' : '#334155',
        cursor: 'pointer',
      }}
    >
      {midi.status === 'on' && midi.devices.length > 0 ? t('toolbar.midi.connected', { n: midi.devices.length }) : t('toolbar.midi')}
    </button>
  );
};

const WS_SELECT: React.CSSProperties = {
  padding: '0.35rem 0.6rem',
  fontSize: '0.825rem',
  borderRadius: '6px',
  border: '1px solid #cbd5e1',
  backgroundColor: '#ffffff',
  color: '#334155',
};

export const ToolbarSettings: React.FC<ToolbarSettingsProps> = ({ viewMode = 'continuous', onChangeViewMode, sound, midi, workspace }) => {
  const { t, language, setLanguage, noteNameStyle, setNoteNameStyle, zoom, setZoom, measuresPerLine, setMeasuresPerLine, turkishTools, setTurkishTools } = useI18n();

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem 0.85rem', flexWrap: 'wrap' }}>
      {onChangeViewMode && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
          <label htmlFor="view-select" style={{ fontSize: '0.825rem', color: '#64748b' }}>
            {t('toolbar.view')}:
          </label>
          <select
            id="view-select"
            data-testid="view-select"
            value={viewMode}
            onChange={(e) => {
              const val = e.target.value === 'page' ? 'page' : 'continuous';
              e.target.blur();
              onChangeViewMode(val);
            }}
            style={{
              padding: '0.35rem 0.6rem',
              fontSize: '0.825rem',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              color: '#334155',
              cursor: 'pointer',
            }}
          >
            <option value="continuous">{t('toolbar.viewContinuous')}</option>
            <option value="page">{t('toolbar.viewPage')}</option>
          </select>
        </div>
      )}

      {workspace && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
          <select
            data-testid="toolbar-layout-select"
            aria-label={t('workspace.layout')}
            title={t('workspace.layout')}
            value={workspace.layout}
            onChange={(e) => {
              e.target.blur();
              workspace.onChangeLayout(parseToolbarLayout(e.target.value));
            }}
            style={WS_SELECT}
          >
            <option value="classic">{t('workspace.layoutClassic')}</option>
            <option value="tabs">{t('workspace.layoutTabs')}</option>
            <option value="panel">{t('workspace.layoutPanel')}</option>
          </select>
          <select
            data-testid="work-width-select"
            aria-label={t('workspace.width')}
            title={t('workspace.width')}
            value={workspace.workWidth}
            onChange={(e) => {
              e.target.blur();
              workspace.onChangeWorkWidth(e.target.value === 'a4' ? 'a4' : 'wide');
            }}
            style={WS_SELECT}
          >
            <option value="wide">{t('workspace.widthWide')}</option>
            <option value="a4">{t('workspace.widthA4')}</option>
          </select>
          {workspace.layout === 'panel' && (
            <>
              <select
                data-testid="panel-width-select"
                aria-label={t('workspace.panelWidth')}
                title={t('workspace.panelWidth')}
                value={(Object.values(PANEL_WIDTH_PRESETS) as number[]).includes(workspace.panelWidth) ? String(workspace.panelWidth) : 'custom'}
                onChange={(e) => {
                  e.target.blur();
                  if (e.target.value !== 'custom') workspace.onChangePanelWidth(Number.parseInt(e.target.value, 10));
                }}
                style={WS_SELECT}
              >
                <option value={String(PANEL_WIDTH_PRESETS.narrow)}>{t('workspace.panelNarrow')}</option>
                <option value={String(PANEL_WIDTH_PRESETS.medium)}>{t('workspace.panelMedium')}</option>
                <option value={String(PANEL_WIDTH_PRESETS.wide)}>{t('workspace.panelWide')}</option>
                <option value="custom">{t('workspace.panelCustom', { n: workspace.panelWidth })}</option>
              </select>
              <select
                data-testid="panel-side-select"
                aria-label={t('workspace.panelSide')}
                title={t('workspace.panelSide')}
                value={workspace.panelSide}
                onChange={(e) => {
                  e.target.blur();
                  workspace.onChangePanelSide(parsePanelSide(e.target.value));
                }}
                style={WS_SELECT}
              >
                <option value="left">{t('workspace.panelLeft')}</option>
                <option value="right">{t('workspace.panelRight')}</option>
              </select>
            </>
          )}
          <button
            type="button"
            data-testid="btn-focus-mode"
            title={t('workspace.focus')}
            onClick={(e) => {
              e.currentTarget.blur();
              workspace.onToggleFocus();
            }}
            style={{ ...WS_SELECT, cursor: 'pointer' }}
          >
            {t('workspace.focusShort')}
          </button>
          <button
            type="button"
            data-testid="btn-shortcuts"
            title={t('workspace.shortcuts')}
            onClick={(e) => {
              e.currentTarget.blur();
              workspace.onOpenShortcuts();
            }}
            style={{ ...WS_SELECT, cursor: 'pointer' }}
          >
            {'⌨'}
          </button>
        </div>
      )}

      {sound && <SoundSettings {...sound} />}

      {midi && <MidiButton midi={midi} />}

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
        <label htmlFor="zoom-select" style={{ fontSize: '0.825rem', color: '#64748b' }}>
          {t('toolbar.zoom')}:
        </label>
        <select
          id="zoom-select"
          value={zoom}
          onChange={(e) => {
            const val = parseFloat(e.target.value);
            e.target.blur();
            setZoom(val);
          }}
          style={{
            padding: '0.35rem 0.6rem',
            fontSize: '0.825rem',
            borderRadius: '6px',
            border: '1px solid #cbd5e1',
            backgroundColor: '#ffffff',
            color: '#334155',
            cursor: 'pointer',
          }}
        >
          <option value={0.75}>75%</option>
          <option value={1.0}>100%</option>
          <option value={1.5}>150%</option>
          <option value={2.0}>200%</option>
        </select>
      </div>

      {viewMode === 'continuous' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
          <label htmlFor="measures-select" style={{ fontSize: '0.825rem', color: '#64748b' }}>
            {t('toolbar.measuresPerLine')}:
          </label>
          <select
            id="measures-select"
            value={measuresPerLine}
            onChange={(e) => {
              const val = parseInt(e.target.value, 10);
              e.target.blur();
              setMeasuresPerLine(val);
            }}
            style={{
              padding: '0.35rem 0.6rem',
              fontSize: '0.825rem',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              color: '#334155',
              cursor: 'pointer',
            }}
          >
            {MEASURES_PER_LINE_CHOICES.map((n) => (
              <option key={n} value={n}>
                {n === 0 ? t('toolbar.measuresAuto') : n}
              </option>
            ))}
          </select>
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
        <label htmlFor="notename-select" style={{ fontSize: '0.825rem', color: '#64748b' }}>
          {t('toolbar.noteNameStyle')}:
        </label>
        <select
          id="notename-select"
          value={noteNameStyle}
          onChange={(e) => {
            const val = e.target.value as NoteNameStyle;
            e.target.blur();
            setNoteNameStyle(val);
          }}
          style={{
            padding: '0.35rem 0.6rem',
            fontSize: '0.825rem',
            borderRadius: '6px',
            border: '1px solid #cbd5e1',
            backgroundColor: '#ffffff',
            color: '#334155',
            cursor: 'pointer',
          }}
        >
          <option value="solfege">{t('toolbar.styleSolfege')}</option>
          <option value="letter">{t('toolbar.styleLetter')}</option>
        </select>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
        <label htmlFor="language-select" style={{ fontSize: '0.825rem', color: '#64748b' }}>
          {t('toolbar.language')}:
        </label>
        <select
          id="language-select"
          value={language}
          onChange={(e) => {
            const val = e.target.value as Language;
            e.target.blur();
            setLanguage(val);
          }}
          style={{
            padding: '0.35rem 0.6rem',
            fontSize: '0.825rem',
            borderRadius: '6px',
            border: '1px solid #cbd5e1',
            backgroundColor: '#ffffff',
            color: '#334155',
            cursor: 'pointer',
          }}
        >
          <option value="tr">{t('toolbar.langTr')}</option>
          <option value="en">{t('toolbar.langEn')}</option>
        </select>
      </div>

      <label
        title={t('toolbar.turkishToolsTitle')}
        style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.825rem', color: '#64748b', cursor: 'pointer' }}
      >
        <input
          type="checkbox"
          data-testid="turkish-tools-toggle"
          checked={turkishTools}
          onChange={(e) => {
            e.target.blur();
            setTurkishTools(e.target.checked);
          }}
        />
        {t('toolbar.turkishTools')}
      </label>
    </div>
  );
};
