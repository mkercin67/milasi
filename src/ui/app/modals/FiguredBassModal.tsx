// SPDX-License-Identifier: GPL-3.0-or-later
import React from 'react';
import { formatFiguredBass, parseFiguredBass } from '../../../core/figuredBass';
import { useI18n } from '../../i18n';

export interface FiguredBassModalProps {
  isOpen: boolean;
  onClose: () => void;
  text: string;
  setText: (value: string) => void;
  /** Figures offered as buttons. */
  common: readonly string[];
  hasFigures: boolean;
  onApply: () => void;
  onRemove: () => void;
}

const BUTTON: React.CSSProperties = {
  padding: '0.4rem 0.8rem',
  fontSize: '0.85rem',
  borderRadius: '6px',
  border: '1px solid #cbd5e1',
  backgroundColor: '#ffffff',
  color: '#334155',
  cursor: 'pointer',
};
const LABEL: React.CSSProperties = { fontSize: '0.85rem', color: '#475569', fontWeight: 500 };
const FIELD: React.CSSProperties = { padding: '0.4rem 0.6rem', fontSize: '0.9rem', border: '1px solid #cbd5e1', borderRadius: '6px', backgroundColor: '#ffffff' };

/** Figured bass dialog (M14-3): typed figures with a live preview of the stack as it will be written. */
export const FiguredBassModal: React.FC<FiguredBassModalProps> = ({ isOpen, onClose, text, setText, common, hasFigures, onApply, onRemove }) => {
  const { t } = useI18n();
  if (!isOpen) return null;
  const { figuredBass, rejected } = parseFiguredBass(text);
  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid="modal-figured-bass"
      style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onApply();
        }}
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '8px',
          padding: '1.5rem',
          width: '420px',
          maxWidth: '92vw',
          boxShadow: '0 20px 25px -5px rgba(0,0,0,0.15)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.9rem',
        }}
      >
        <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#0f172a' }}>{t('dialog.figuredBass.title')}</h3>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
          <label htmlFor="figured-bass-input" style={LABEL}>
            {t('dialog.figuredBass.text')}
          </label>
          <input id="figured-bass-input" data-testid="figured-bass-input" type="text" maxLength={40} value={text} autoFocus onChange={(e) => setText(e.target.value)} style={FIELD} />
          <span style={{ fontSize: '0.75rem', color: '#64748b' }}>{t('dialog.figuredBass.hint')}</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
          <span style={LABEL}>{t('dialog.figuredBass.preview')}</span>
          <div data-testid="figured-preview" style={{ fontFamily: 'serif', fontSize: '1.4rem', lineHeight: 1.15, minHeight: '2rem', color: '#0f172a', display: 'flex', flexDirection: 'column' }}>
            {figuredBass?.figures.map((f, i) => (
              <span key={i}>{formatFiguredBass({ figures: [f] })}</span>
            ))}
          </div>
          {rejected.length > 0 && (
            <span data-testid="figured-rejected" style={{ fontSize: '0.75rem', color: '#92400e' }}>
              {t('dialog.figuredBass.rejected', { parts: rejected.join(' ') })}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
          <span style={LABEL}>{t('dialog.figuredBass.common')}</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
            {common.map((c) => (
              <button key={c} type="button" data-testid={`btn-figure-${c}`} onClick={() => setText(c)} style={{ ...BUTTON, padding: '0.2rem 0.55rem', fontFamily: 'serif' }}>
                {c}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.6rem', marginTop: '0.3rem' }}>
          <button type="button" data-testid="btn-remove-figured-bass" onClick={onRemove} disabled={!hasFigures} style={{ ...BUTTON, color: '#b91c1c', opacity: hasFigures ? 1 : 0.45 }}>
            {t('dialog.figuredBass.remove')}
          </button>
          <div style={{ display: 'flex', gap: '0.6rem' }}>
            <button type="button" onClick={onClose} style={BUTTON}>
              {t('dialog.cancel')}
            </button>
            <button type="submit" data-testid="btn-apply-figured-bass" style={{ ...BUTTON, fontWeight: 600, border: 'none', backgroundColor: '#2563eb', color: '#ffffff' }}>
              {t('dialog.figuredBass.apply')}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
