// SPDX-License-Identifier: GPL-3.0-or-later
import React from 'react';
import { useI18n } from '../i18n';

/** M11-4: practice settings of the player. A playback setting: not saved in the score, not undoable. */
export interface PracticeSettings {
  /** Speed as a factor of the written tempo (0.25..1.5). */
  speed: number;
  /** Repeat the selected range (or the whole piece) until stopped. */
  loop: boolean;
  /** One bar of clicks before the music. */
  countIn: boolean;
  metronome: boolean;
  /** Loudness of the clicks, 0..1; absent: full (M13-3c). */
  metronomeLevel?: number;
}

export const DEFAULT_PRACTICE: PracticeSettings = { speed: 1, loop: false, countIn: false, metronome: false };

export const SPEED_OPTIONS: readonly number[] = [0.25, 0.5, 0.75, 1, 1.25, 1.5];

export interface PracticeControlsProps {
  practice: PracticeSettings;
  onPracticeChange: (next: PracticeSettings) => void;
}

/** Speed select and the loop, count-in and metronome toggles of the playback toolbar. */
export const PracticeControls: React.FC<PracticeControlsProps> = ({ practice, onPracticeChange }) => {
  const { t } = useI18n();

  const toggle = (
    key: 'loop' | 'countIn' | 'metronome',
    testId: string,
    label: string,
    title: string
  ): React.ReactNode => (
    <button
      type="button"
      data-testid={testId}
      aria-pressed={practice[key]}
      onClick={() => onPracticeChange({ ...practice, [key]: !practice[key] })}
      onMouseDown={(e) => e.preventDefault()}
      title={title}
      style={{
        padding: '0.25rem 0.45rem',
        fontSize: '0.8rem',
        fontWeight: 500,
        color: practice[key] ? '#1e293b' : '#64748b',
        backgroundColor: practice[key] ? '#bbf7d0' : 'transparent',
        border: '1px solid #cbd5e1',
        borderRadius: '4px',
        cursor: 'pointer',
      }}
    >
      {label}
    </button>
  );

  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem', fontSize: '0.8rem', color: '#334155' }}>
        {t('toolbar.speed')}
        <select
          data-testid="select-speed"
          value={String(practice.speed)}
          onChange={(e) => onPracticeChange({ ...practice, speed: Number(e.target.value) })}
          style={{ fontSize: '0.8rem', padding: '0.15rem 0.2rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}
        >
          {SPEED_OPTIONS.map((factor) => (
            <option key={factor} value={String(factor)}>
              {Math.round(factor * 100)}%
            </option>
          ))}
        </select>
      </label>
      {toggle('loop', 'toggle-loop', `🔁 ${t('toolbar.loop')}`, t('toolbar.loopHint'))}
      {toggle('countIn', 'toggle-count-in', t('toolbar.countIn'), t('toolbar.countInHint'))}
      {toggle('metronome', 'toggle-metronome', `🎼 ${t('toolbar.metronome')}`, t('toolbar.metronomeHint'))}
    </span>
  );
};
