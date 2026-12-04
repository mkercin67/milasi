// SPDX-License-Identifier: GPL-3.0-or-later
import React, { useRef, useState } from 'react';
import { useI18n } from '../i18n';
import type { SoundSource } from '../../playback/soundSource';
import type { SoundStatus } from '../../playback/switchableEngine';
import { LARGE_SOUND_FONT_BYTES, looksLikeSoundFont } from '../../playback/soundStore';

export interface SoundSettingsProps {
  source: SoundSource;
  status: SoundStatus;
  /** File name of the SoundFont the user loaded, when there is one. */
  customName?: string;
  onChooseSource: (kind: SoundSource['kind']) => void;
  /** Keeps the file and switches to it; false when it could not be kept. */
  onLoadFile: (file: File) => Promise<boolean>;
  onRemoveFile: () => void;
}

const SELECT_STYLE: React.CSSProperties = {
  padding: '0.35rem 0.6rem',
  fontSize: '0.825rem',
  borderRadius: '6px',
  border: '1px solid #cbd5e1',
  backgroundColor: '#ffffff',
  color: '#334155',
  cursor: 'pointer',
};

const BUTTON_STYLE: React.CSSProperties = { ...SELECT_STYLE, maxWidth: '14rem', overflow: 'hidden', textOverflow: 'ellipsis' };

/** The sound choice of the settings (M13-3): which sounds play, the user's own SoundFont, and what is happening. */
export const SoundSettings: React.FC<SoundSettingsProps> = ({ source, status, customName, onChooseSource, onLoadFile, onRemoveFile }) => {
  const { t } = useI18n();
  const fileInput = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string | undefined>();

  const chooseFile = async (file: File): Promise<void> => {
    setProblem(undefined);
    const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    if (!looksLikeSoundFont(header)) {
      setProblem(t('toolbar.soundNotSoundFont', { name: file.name }));
      return;
    }
    if (file.size > LARGE_SOUND_FONT_BYTES && !window.confirm(t('toolbar.soundLargeWarning', { megabytes: Math.round(file.size / 1048576) }))) return;
    if (!(await onLoadFile(file))) setProblem(t('toolbar.soundSaveFailed'));
  };

  let message = problem;
  if (!message && status.phase === 'loading') {
    message = status.progress === undefined ? t('toolbar.soundLoading') : t('toolbar.soundLoadingPercent', { percent: Math.round(status.progress * 100) });
  }
  if (!message && status.phase === 'fallback') message = t('toolbar.soundFallback');

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }} data-testid="sound-settings">
      <label htmlFor="sound-select" style={{ fontSize: '0.825rem', color: '#64748b' }}>
        {t('toolbar.sound')}:
      </label>
      <select
        id="sound-select"
        data-testid="sound-select"
        value={source.kind}
        onChange={(e) => {
          const kind = e.target.value;
          e.target.blur();
          if (kind === 'standard' || kind === 'builtin' || kind === 'custom') onChooseSource(kind);
        }}
        style={SELECT_STYLE}
        title={source.kind === 'standard' ? t('toolbar.soundCredit') : undefined}
      >
        <option value="standard">{t('toolbar.soundStandard')}</option>
        <option value="builtin">{t('toolbar.soundBuiltin')}</option>
        {customName !== undefined && <option value="custom">{t('toolbar.soundCustom', { name: customName })}</option>}
      </select>
      <button type="button" data-testid="sound-load" style={BUTTON_STYLE} onClick={() => fileInput.current?.click()}>
        {t('toolbar.soundLoadFile')}
      </button>
      <input
        ref={fileInput}
        type="file"
        accept=".sf2,.sf3,.dls"
        data-testid="sound-file"
        style={{ display: 'none' }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void chooseFile(file);
        }}
      />
      {customName !== undefined && (
        <button type="button" data-testid="sound-remove" style={BUTTON_STYLE} onClick={onRemoveFile}>
          {t('toolbar.soundRemoveFile')}
        </button>
      )}
      {message && (
        <span data-testid="sound-status" role="status" style={{ fontSize: '0.8rem', color: status.phase === 'fallback' || problem ? '#b45309' : '#64748b' }}>
          {message}
        </span>
      )}
    </div>
  );
};
