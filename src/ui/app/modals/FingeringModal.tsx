// SPDX-License-Identifier: GPL-3.0-or-later
import React from 'react';
import { FINGERS, type Finger } from '../../../core/model';
import { useI18n } from '../../i18n';

export interface FingeringTone {
  /** Name of the tone, e.g. "C4". */
  label: string;
  finger: Finger | undefined;
}

export interface FingeringModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** The tones of the selected note, from the highest to the lowest; `index` is the position in the note. */
  tones: ReadonlyArray<FingeringTone & { index: number }>;
  onSetFinger: (index: number, finger: Finger | undefined) => void;
  onApply: () => void;
}

const BUTTON: React.CSSProperties = {
  padding: '0.3rem 0.65rem',
  fontSize: '0.9rem',
  borderRadius: '6px',
  border: '1px solid #cbd5e1',
  backgroundColor: '#ffffff',
  color: '#334155',
  cursor: 'pointer',
};
const ACTIVE: React.CSSProperties = { backgroundColor: '#dbeafe', border: '1px solid #60a5fa', color: '#1e3a8a', fontWeight: 600 };

/** Fingering dialog (M12-3): a finger number 0 to 5 for every tone of the selected note. */
export const FingeringModal: React.FC<FingeringModalProps> = ({ isOpen, onClose, tones, onSetFinger, onApply }) => {
  const { t } = useI18n();
  if (!isOpen) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid="modal-fingering"
      style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}
    >
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '8px',
          padding: '1.5rem',
          width: '440px',
          maxWidth: '92vw',
          maxHeight: '90vh',
          overflowY: 'auto',
          boxShadow: '0 20px 25px -5px rgba(0,0,0,0.15)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.9rem',
        }}
      >
        <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#0f172a' }}>{t('dialog.fingering.title')}</h3>
        <span style={{ fontSize: '0.75rem', color: '#64748b' }}>{t('dialog.fingering.hint')}</span>
        {tones.map((tone) => (
          <div key={tone.index} data-testid={`finger-row-${tone.index}`} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <span style={{ width: '3.5rem', fontSize: '0.9rem', color: '#334155' }}>{tone.label}</span>
            {FINGERS.map((f) => (
              <button
                key={f}
                type="button"
                data-testid={`btn-finger-${tone.index}-${f}`}
                aria-pressed={tone.finger === f}
                onClick={() => onSetFinger(tone.index, f)}
                style={{ ...BUTTON, ...(tone.finger === f ? ACTIVE : {}) }}
              >
                {f}
              </button>
            ))}
            <button
              type="button"
              data-testid={`btn-finger-${tone.index}-none`}
              aria-pressed={tone.finger === undefined}
              onClick={() => onSetFinger(tone.index, undefined)}
              style={{ ...BUTTON, ...(tone.finger === undefined ? ACTIVE : {}) }}
            >
              {t('dialog.fingering.none')}
            </button>
          </div>
        ))}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.3rem' }}>
          <button type="button" onClick={onClose} style={BUTTON}>
            {t('dialog.cancel')}
          </button>
          <button type="button" data-testid="btn-apply-fingering" onClick={onApply} style={{ ...BUTTON, fontWeight: 600, border: 'none', backgroundColor: '#2563eb', color: '#ffffff' }}>
            {t('dialog.fingering.apply')}
          </button>
        </div>
      </div>
    </div>
  );
};
