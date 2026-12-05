// SPDX-License-Identifier: GPL-3.0-or-later
import React from 'react';
import { Language, NoteNameStyle, useI18n } from '../i18n';
import { MEASURES_PER_LINE_CHOICES } from '../i18n/context';
import { SoundSettings, type SoundSettingsProps } from './SoundSettings';

export type ViewMode = 'continuous' | 'page';

export interface ToolbarSettingsProps {
  viewMode?: ViewMode;
  onChangeViewMode?: (mode: ViewMode) => void;
  /** The sound choice (M13-3); absent when the app runs with a fake engine. */
  sound?: SoundSettingsProps;
}

export const ToolbarSettings: React.FC<ToolbarSettingsProps> = ({ viewMode = 'continuous', onChangeViewMode, sound }) => {
  const { t, language, setLanguage, noteNameStyle, setNoteNameStyle, zoom, setZoom, measuresPerLine, setMeasuresPerLine, turkishTools, setTurkishTools } = useI18n();

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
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

      {sound && <SoundSettings {...sound} />}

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
