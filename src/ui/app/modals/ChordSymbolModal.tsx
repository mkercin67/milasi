// SPDX-License-Identifier: GPL-3.0-or-later
import React from 'react';
import { formatChordSymbol, parseChordSymbol } from '../../../core/chordSymbol';
import { MAX_CHORD_TEXT_LENGTH } from '../../../core/model';
import { useI18n } from '../../i18n';

export interface ChordSymbolModalProps {
  isOpen: boolean;
  onClose: () => void;
  text: string;
  setText: (value: string) => void;
  /** Chords of the key of the measure, offered as buttons. */
  common: readonly string[];
  hasSymbol: boolean;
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

/** Chord symbol dialog (M12-3): typed text with a live preview of how it will be written. */
export const ChordSymbolModal: React.FC<ChordSymbolModalProps> = ({ isOpen, onClose, text, setText, common, hasSymbol, onApply, onRemove }) => {
  const { t } = useI18n();
  if (!isOpen) return null;
  const parsed = parseChordSymbol(text);
  const understood = parsed !== undefined && 'root' in parsed;
  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid="modal-chord-symbol"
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
        <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#0f172a' }}>{t('dialog.chordSymbol.title')}</h3>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
          <label htmlFor="chord-symbol-input" style={LABEL}>
            {t('dialog.chordSymbol.text')} ({MAX_CHORD_TEXT_LENGTH})
          </label>
          <input
            id="chord-symbol-input"
            data-testid="chord-symbol-input"
            type="text"
            maxLength={MAX_CHORD_TEXT_LENGTH}
            value={text}
            autoFocus
            onChange={(e) => setText(e.target.value)}
            style={FIELD}
          />
          <span style={{ fontSize: '0.75rem', color: '#64748b' }}>{t('dialog.chordSymbol.hint')}</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
          <span style={LABEL}>{t('dialog.chordSymbol.preview')}</span>
          <span data-testid="chord-preview" style={{ fontFamily: 'serif', fontSize: '1.6rem', minHeight: '2rem', color: '#0f172a' }}>
            {parsed ? formatChordSymbol(parsed) : ''}
          </span>
          {parsed && (
            <span data-testid="chord-understood" style={{ fontSize: '0.75rem', color: understood ? '#166534' : '#92400e' }}>
              {understood ? t('dialog.chordSymbol.understood') : t('dialog.chordSymbol.asText')}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
          <span style={LABEL}>{t('dialog.chordSymbol.common')}</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
            {common.map((c) => (
              <button
                key={c}
                type="button"
                data-testid={`btn-chord-${c}`}
                onClick={() => setText(c)}
                style={{ ...BUTTON, padding: '0.2rem 0.55rem', fontFamily: 'serif' }}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.6rem', marginTop: '0.3rem' }}>
          <button type="button" data-testid="btn-remove-chord-symbol" onClick={onRemove} disabled={!hasSymbol} style={{ ...BUTTON, color: '#b91c1c', opacity: hasSymbol ? 1 : 0.45 }}>
            {t('dialog.chordSymbol.remove')}
          </button>
          <div style={{ display: 'flex', gap: '0.6rem' }}>
            <button type="button" onClick={onClose} style={BUTTON}>
              {t('dialog.cancel')}
            </button>
            <button type="submit" data-testid="btn-apply-chord-symbol" style={{ ...BUTTON, fontWeight: 600, border: 'none', backgroundColor: '#2563eb', color: '#ffffff' }}>
              {t('dialog.chordSymbol.apply')}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
