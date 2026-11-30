// SPDX-License-Identifier: GPL-3.0-or-later
import React from 'react';
import { MAX_REHEARSAL_LENGTH } from '../../../core/model';
import { useI18n } from '../../i18n';

export interface RehearsalModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Measure number the mark belongs to (shown in the title). */
  measureNumber: number;
  text: string;
  setText: (value: string) => void;
  /** True when the measure already has a mark (the dialog offers to remove it). */
  hasMark: boolean;
  onApply: () => void;
  onRemove: () => void;
}

const BUTTON: React.CSSProperties = {
  padding: '0.45rem 0.9rem',
  fontSize: '0.875rem',
  borderRadius: '6px',
  border: '1px solid #cbd5e1',
  backgroundColor: '#ffffff',
  color: '#334155',
  cursor: 'pointer',
};

/** Rehearsal mark dialog (M10-3): free text up to 24 characters, boxed above the top staff. */
export const RehearsalModal: React.FC<RehearsalModalProps> = ({
  isOpen,
  onClose,
  measureNumber,
  text,
  setText,
  hasMark,
  onApply,
  onRemove,
}) => {
  const { t } = useI18n();
  if (!isOpen) return null;
  const canApply = text.trim() !== '';
  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid="modal-rehearsal"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.45)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
      }}
    >
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '8px',
          padding: '1.5rem',
          width: '360px',
          maxWidth: '90vw',
          boxShadow: '0 20px 25px -5px rgba(0,0,0,0.15)',
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem',
        }}
      >
        <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#0f172a' }}>
          {t('dialog.rehearsal.title')} ({t('dialog.rehearsal.measure')} {measureNumber})
        </h3>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (canApply) onApply();
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}
        >
          <label htmlFor="rehearsal-text-input" style={{ fontSize: '0.85rem', color: '#475569', fontWeight: 500 }}>
            {t('dialog.rehearsal.text')} ({MAX_REHEARSAL_LENGTH})
          </label>
          <input
            id="rehearsal-text-input"
            data-testid="rehearsal-text-input"
            type="text"
            maxLength={MAX_REHEARSAL_LENGTH}
            value={text}
            autoFocus
            onChange={(e) => setText(e.target.value)}
            style={{ padding: '0.45rem 0.65rem', fontSize: '0.9rem', border: '1px solid #cbd5e1', borderRadius: '6px', outline: 'none' }}
          />
          <span style={{ fontSize: '0.75rem', color: '#64748b' }}>{t('dialog.rehearsal.hint')}</span>
        </form>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
          {hasMark && (
            <button type="button" data-testid="btn-remove-rehearsal" onClick={onRemove} style={{ ...BUTTON, marginRight: 'auto', color: '#b91c1c' }}>
              {t('dialog.rehearsal.remove')}
            </button>
          )}
          <button type="button" onClick={onClose} style={BUTTON}>
            {t('dialog.cancel')}
          </button>
          <button
            type="button"
            data-testid="btn-apply-rehearsal"
            disabled={!canApply}
            onClick={onApply}
            style={{ ...BUTTON, fontWeight: 600, border: 'none', backgroundColor: canApply ? '#2563eb' : '#94a3b8', color: '#ffffff' }}
          >
            {t('dialog.rehearsal.apply')}
          </button>
        </div>
      </div>
    </div>
  );
};
