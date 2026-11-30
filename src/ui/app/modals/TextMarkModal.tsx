// SPDX-License-Identifier: GPL-3.0-or-later
import React from 'react';
import { MAX_TEXT_MARKS, MAX_TEXT_MARK_LENGTH, type TextMark, type TextMarkStyle } from '../../../core/model';
import { COMMON_TEXT_EXPRESSIONS } from '../../../core/textMarks';
import { useI18n } from '../../i18n';

export interface TextMarkModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** The marks of the event as edited so far (applied with "Tamam"). */
  marks: TextMark[];
  /** Index of the mark loaded into the form, or null when the form adds a new one. */
  editIndex: number | null;
  text: string;
  setText: (value: string) => void;
  style: TextMarkStyle;
  setStyle: (value: TextMarkStyle) => void;
  placement: 'above' | 'below';
  setPlacement: (value: 'above' | 'below') => void;
  onPickExpression: (text: string, style: TextMarkStyle) => void;
  onSubmitForm: () => void;
  onEditMark: (index: number) => void;
  onRemoveMark: (index: number) => void;
  onApply: () => void;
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

/** Text dialog (M10-3): expression, technique or plain text on the selected note or rest; edits and removes existing marks. */
export const TextMarkModal: React.FC<TextMarkModalProps> = ({
  isOpen,
  onClose,
  marks,
  editIndex,
  text,
  setText,
  style,
  setStyle,
  placement,
  setPlacement,
  onPickExpression,
  onSubmitForm,
  onEditMark,
  onRemoveMark,
  onApply,
}) => {
  const { t } = useI18n();
  if (!isOpen) return null;
  const canSubmit = text.trim() !== '' && (editIndex !== null || marks.length < MAX_TEXT_MARKS);
  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid="modal-text-mark"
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
          width: '460px',
          maxWidth: '92vw',
          maxHeight: '90vh',
          overflowY: 'auto',
          boxShadow: '0 20px 25px -5px rgba(0,0,0,0.15)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.9rem',
        }}
      >
        <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#0f172a' }}>{t('dialog.textMark.title')}</h3>

        {marks.length > 0 && (
          <ul data-testid="text-mark-list" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
            {marks.map((m, i) => (
              <li
                key={`${i}-${m.text}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  padding: '0.25rem 0.5rem',
                  borderRadius: '6px',
                  border: editIndex === i ? '1px solid #93c5fd' : '1px solid #e2e8f0',
                  backgroundColor: editIndex === i ? '#eff6ff' : '#f8fafc',
                }}
              >
                <span style={{ flex: 1, fontStyle: m.style === 'plain' ? 'normal' : 'italic', fontFamily: 'serif' }}>{m.text}</span>
                <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                  {t(`dialog.textMark.placement.${m.placement}`)}
                </span>
                <button type="button" data-testid={`btn-edit-text-mark-${i}`} onClick={() => onEditMark(i)} style={{ ...BUTTON, padding: '0.15rem 0.5rem' }}>
                  {t('dialog.textMark.edit')}
                </button>
                <button
                  type="button"
                  data-testid={`btn-remove-text-mark-${i}`}
                  onClick={() => onRemoveMark(i)}
                  aria-label={t('dialog.textMark.remove')}
                  title={t('dialog.textMark.remove')}
                  style={{ ...BUTTON, padding: '0.15rem 0.5rem', color: '#b91c1c' }}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }} aria-label={t('dialog.textMark.common')}>
          {COMMON_TEXT_EXPRESSIONS.map((e) => (
            <button
              key={e.text}
              type="button"
              data-testid={`btn-expression-${e.text}`}
              onClick={() => onPickExpression(e.text, e.style)}
              style={{ ...BUTTON, padding: '0.2rem 0.55rem', fontStyle: 'italic', fontFamily: 'serif' }}
            >
              {e.text}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (canSubmit) onSubmitForm();
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}
        >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
          <label htmlFor="text-mark-input" style={LABEL}>
            {t('dialog.textMark.text')} ({MAX_TEXT_MARK_LENGTH})
          </label>
          <input
            id="text-mark-input"
            data-testid="text-mark-input"
            type="text"
            maxLength={MAX_TEXT_MARK_LENGTH}
            value={text}
            autoFocus
            onChange={(e) => setText(e.target.value)}
            style={FIELD}
          />
        </div>

        <div style={{ display: 'flex', gap: '1rem' }}>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
            <label htmlFor="text-mark-style" style={LABEL}>
              {t('dialog.textMark.style')}
            </label>
            <select id="text-mark-style" data-testid="text-mark-style" value={style} onChange={(e) => setStyle(e.target.value as TextMarkStyle)} style={FIELD}>
              <option value="expression">{t('dialog.textMark.style.expression')}</option>
              <option value="technique">{t('dialog.textMark.style.technique')}</option>
              <option value="plain">{t('dialog.textMark.style.plain')}</option>
            </select>
          </div>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
            <label htmlFor="text-mark-placement" style={LABEL}>
              {t('dialog.textMark.placement')}
            </label>
            <select
              id="text-mark-placement"
              data-testid="text-mark-placement"
              value={placement}
              onChange={(e) => setPlacement(e.target.value as 'above' | 'below')}
              style={FIELD}
            >
              <option value="above">{t('dialog.textMark.placement.above')}</option>
              <option value="below">{t('dialog.textMark.placement.below')}</option>
            </select>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <button type="submit" data-testid="btn-submit-text-mark" disabled={!canSubmit} style={{ ...BUTTON, opacity: canSubmit ? 1 : 0.5 }}>
            {editIndex === null ? t('dialog.textMark.add') : t('dialog.textMark.update')}
          </button>
          {marks.length >= MAX_TEXT_MARKS && editIndex === null && (
            <span style={{ fontSize: '0.75rem', color: '#92400e' }}>{t('dialog.textMark.full')}</span>
          )}
        </div>
        </form>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.3rem' }}>
          <button type="button" onClick={onClose} style={BUTTON}>
            {t('dialog.cancel')}
          </button>
          <button
            type="button"
            data-testid="btn-apply-text-mark"
            onClick={onApply}
            style={{ ...BUTTON, fontWeight: 600, border: 'none', backgroundColor: '#2563eb', color: '#ffffff' }}
          >
            {t('dialog.textMark.apply')}
          </button>
        </div>
      </div>
    </div>
  );
};
