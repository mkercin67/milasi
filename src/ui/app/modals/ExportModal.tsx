// SPDX-License-Identifier: GPL-3.0-or-later
import React from 'react';
import { useI18n } from '../../i18n';

export type ExportChoice = 'musicxml' | 'mxl' | 'abc' | 'midi' | 'wav' | 'mp3';

export interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onChoose: (choice: ExportChoice) => void;
}

const CHOICES: ExportChoice[] = ['mxl', 'musicxml', 'abc', 'midi', 'wav', 'mp3'];

export const ExportModal: React.FC<ExportModalProps> = ({ isOpen, onClose, onChoose }) => {
  const { t } = useI18n();
  if (!isOpen) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid="export-dialog"
      style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}
      onClick={onClose}
    >
      <div
        style={{ backgroundColor: '#ffffff', borderRadius: '8px', padding: '1.5rem', width: '780px', maxWidth: '92vw', maxHeight: '92vh', overflowY: 'auto', boxShadow: '0 20px 40px rgba(15, 23, 42, 0.3)', display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.75rem', alignContent: 'start' }}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#0f172a', gridColumn: '1 / -1' }}>{t('dialog.export.title')}</h3>
        {CHOICES.map((c) => (
          <button
            key={c}
            type="button"
            data-testid={`export-${c}`}
            onClick={() => onChoose(c)}
            style={{ textAlign: 'left', padding: '0.6rem 0.8rem', border: '1px solid #cbd5e1', borderRadius: '6px', backgroundColor: '#f8fafc', cursor: 'pointer' }}
          >
            <div style={{ fontWeight: 600, color: '#0f172a' }}>{t(`dialog.export.${c}`)}</div>
            <div style={{ fontSize: '0.8rem', color: '#475569' }}>{t(`dialog.export.${c}.hint`)}</div>
          </button>
        ))}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gridColumn: '1 / -1', position: 'sticky', bottom: '-1.5rem', backgroundColor: '#ffffff', padding: '0.6rem 0 1.5rem', margin: '0 0 -1.5rem' }}>
          <button type="button" data-testid="export-close" onClick={onClose} style={{ padding: '0.4rem 0.9rem', border: '1px solid #cbd5e1', borderRadius: '6px', backgroundColor: '#ffffff', cursor: 'pointer' }}>
            {t('dialog.export.close')}
          </button>
        </div>
      </div>
    </div>
  );
};
