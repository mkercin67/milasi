// SPDX-License-Identifier: GPL-3.0-or-later
import React, { useEffect, useMemo, useState } from 'react';
import type { Score } from '../../../core/model';
import { INTERVAL_PRESETS, type Interval, transposeScoreProblems } from '../../../core/transposeScore';
import { useI18n } from '../../i18n';

export interface TransposeModalProps {
  isOpen: boolean;
  onClose: () => void;
  score: Score;
  /** Called with the chosen interval when the user applies a transposition that has no problem. */
  onApply: (interval: Interval) => void;
}

/** Transpose the whole score by an interval (M18); a transposition that cannot be written is explained and cannot be applied. */
export const TransposeModal: React.FC<TransposeModalProps> = ({ isOpen, onClose, score, onApply }) => {
  const { t } = useI18n();
  const [direction, setDirection] = useState<'up' | 'down'>('up');
  const [intervalId, setIntervalId] = useState<string>('M2');
  useEffect(() => {
    if (isOpen) {
      setDirection('up');
      setIntervalId('M2');
    }
  }, [isOpen]);
  const interval = useMemo<Interval>(() => {
    const p = INTERVAL_PRESETS.find((x) => x.id === intervalId) ?? INTERVAL_PRESETS[1];
    const sign = direction === 'up' ? 1 : -1;
    return { diatonic: sign * p.diatonic, chromatic: sign * p.chromatic };
  }, [direction, intervalId]);
  const problems = useMemo(() => (isOpen ? transposeScoreProblems(score, interval) : []), [isOpen, score, interval]);
  if (!isOpen) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid="modal-transpose"
      style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}
    >
      <div style={{ backgroundColor: '#ffffff', borderRadius: '8px', padding: '1.5rem', width: '400px', maxWidth: '90vw', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.15)', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#0f172a' }}>{t('dialog.transpose.title')}</h3>
        <div style={{ display: 'flex', gap: '1rem' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.9rem' }}>
            <input type="radio" name="transpose-direction" data-testid="transpose-up" checked={direction === 'up'} onChange={() => setDirection('up')} />
            {t('dialog.transpose.up')}
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.9rem' }}>
            <input type="radio" name="transpose-direction" data-testid="transpose-down" checked={direction === 'down'} onChange={() => setDirection('down')} />
            {t('dialog.transpose.down')}
          </label>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <label htmlFor="transpose-interval" style={{ fontSize: '0.85rem', color: '#475569', fontWeight: 500 }}>
            {t('dialog.transpose.interval')}
          </label>
          <select
            id="transpose-interval"
            data-testid="transpose-interval"
            value={intervalId}
            onChange={(e) => setIntervalId(e.target.value)}
            style={{ padding: '0.45rem 0.65rem', fontSize: '0.9rem', border: '1px solid #cbd5e1', borderRadius: '6px', backgroundColor: '#ffffff' }}
          >
            {INTERVAL_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {t(`dialog.transpose.interval.${p.id}`)}
              </option>
            ))}
          </select>
          <span style={{ fontSize: '0.78rem', color: '#64748b' }}>{t('dialog.transpose.hint')}</span>
        </div>
        {problems.map((p) => (
          <div key={p.code} role="alert" data-testid={`transpose-problem-${p.code}`} style={{ fontSize: '0.85rem', color: '#b91c1c' }}>
            {t(`dialog.transpose.problem.${p.code}`, { count: p.count })}
          </div>
        ))}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
          <button type="button" onClick={onClose} style={{ padding: '0.45rem 0.9rem', fontSize: '0.875rem', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: '#334155', cursor: 'pointer' }}>
            {t('dialog.cancel')}
          </button>
          <button
            type="button"
            data-testid="btn-apply-transpose"
            disabled={problems.length > 0}
            onClick={() => onApply(interval)}
            style={{ padding: '0.45rem 0.9rem', fontSize: '0.875rem', fontWeight: 600, borderRadius: '6px', border: 'none', backgroundColor: problems.length > 0 ? '#94a3b8' : '#2563eb', color: '#ffffff', cursor: problems.length > 0 ? 'not-allowed' : 'pointer' }}
          >
            {t('dialog.transpose.apply')}
          </button>
        </div>
      </div>
    </div>
  );
};
