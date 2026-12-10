// SPDX-License-Identifier: GPL-3.0-or-later
import React, { useEffect, useState } from 'react';
import { useI18n } from '../../i18n';
import { GUIDE_SECTIONS, printKeyboardSheet } from '../../keyboardSheet';
import { isEscapeEvent, type EditorMode } from '../../keymap';
import {
  actionLabelKey,
  chordText,
  entriesForMode,
  entriesOfKey,
  GUIDE_MODES,
  GUIDE_MODIFIERS,
  keycapText,
  KEYBOARD_ROWS,
  type GuideModifiers,
} from '../../shortcutGuide';

export interface ShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const BUTTON: React.CSSProperties = {
  padding: '0.35rem 0.7rem',
  fontSize: '0.85rem',
  borderRadius: '6px',
  border: '1px solid #cbd5e1',
  backgroundColor: '#ffffff',
  color: '#334155',
  cursor: 'pointer',
};

/**
 * Keyboard shortcut guide (M31): a drawn keyboard that shows what each key does with the chosen modifiers and mode, and
 * the full list of shortcuts for that mode. Built from the key table, so it is always the real set.
 */
export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ isOpen, onClose }) => {
  const { t, language } = useI18n();
  const [modifiers, setModifiers] = useState<GuideModifiers>('none');
  const [mode, setMode] = useState<EditorMode>('input');
  const [picked, setPicked] = useState<string | null>(null);
  const [view, setView] = useState<'keys' | 'guide'>('keys');
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e: KeyboardEvent): void => {
      if (isEscapeEvent(e)) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);
  if (!isOpen) return null;
  const label = (action: string): string =>
    action.startsWith('nudge') ? `${t('shortcut.act.nudge')} (${action.slice(6)})` : t(`shortcut.act.${actionLabelKey(action)}`);
  const pickedEntries = picked ? entriesOfKey(picked, modifiers, mode) : [];
  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid="modal-shortcuts"
      style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}
    >
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '8px',
          padding: '1.25rem',
          width: '860px',
          maxWidth: '94vw',
          maxHeight: '94vh',
          overflowY: 'auto',
          boxShadow: '0 20px 25px -5px rgba(0,0,0,0.15)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.8rem',
          color: '#334155',
          fontSize: '0.9rem',
        }}
      >
        <h3 style={{ margin: 0, fontSize: '1.2rem', color: '#0f172a' }}>{t('shortcut.title')}</h3>
        <div style={{ display: 'flex', gap: '0.3rem' }}>
          {(['keys', 'guide'] as const).map((v) => (
            <button
              key={v}
              type="button"
              data-testid={`shortcut-view-${v}`}
              aria-pressed={view === v}
              onClick={() => setView(v)}
              style={{ ...BUTTON, fontWeight: 600, color: view === v ? '#0f766e' : '#334155', borderColor: view === v ? '#0f766e' : '#cbd5e1', backgroundColor: view === v ? '#f0fdfa' : '#ffffff' }}
            >
              {t(v === 'keys' ? 'shortcut.viewKeys' : 'shortcut.viewGuide')}
            </button>
          ))}
        </div>
        {view === 'guide' ? (
          <div data-testid="shortcut-guide" style={{ columns: 2, columnGap: '1.5rem' }}>
            <p style={{ margin: '0 0 0.6rem', color: '#64748b' }}>{t('guide.intro')}</p>
            {Array.from({ length: GUIDE_SECTIONS }, (_, n) => n + 1).map((n) => (
              <div key={n} style={{ breakInside: 'avoid', marginBottom: '0.8rem' }}>
                <h4 style={{ margin: '0 0 0.25rem', color: '#0f766e' }}>{t(`guide.s${n}.title`)}</h4>
                <ol style={{ margin: 0, paddingLeft: '1.2rem', lineHeight: 1.45 }}>
                  {t(`guide.s${n}.steps`)
                    .split('\n')
                    .map((line, k) => (
                      <li key={k}>{line}</li>
                    ))}
                </ol>
              </div>
            ))}
          </div>
        ) : (
          <>
        <p style={{ margin: 0, color: '#64748b' }}>{t('shortcut.intro')}</p>

        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: '0.3rem', alignItems: 'center' }}>
            <span>{t('shortcut.modifiers')}:</span>
            {GUIDE_MODIFIERS.map((m) => (
              <button
                key={m}
                type="button"
                data-testid={`shortcut-mod-${m}`}
                aria-pressed={modifiers === m}
                onClick={() => setModifiers(m)}
                style={{ ...BUTTON, backgroundColor: modifiers === m ? '#dbeafe' : '#ffffff' }}
              >
                {m === 'none' ? t('shortcut.modNone') : m}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: '0.3rem', alignItems: 'center' }}>
            <span>{t('shortcut.mode')}:</span>
            {GUIDE_MODES.map((m) => (
              <button
                key={m}
                type="button"
                data-testid={`shortcut-mode-${m}`}
                aria-pressed={mode === m}
                onClick={() => setMode(m)}
                style={{ ...BUTTON, backgroundColor: mode === m ? '#dbeafe' : '#ffffff' }}
              >
                {t(`mode.${m}`)}
              </button>
            ))}
          </div>
        </div>

        <div data-testid="shortcut-keyboard" style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'center' }}>
          {KEYBOARD_ROWS.map((row, r) => (
            <div key={r} style={{ display: 'flex', gap: '4px' }}>
              {row.map((code) => {
                const has = entriesOfKey(code, modifiers, mode).length > 0;
                return (
                  <button
                    key={code}
                    type="button"
                    data-testid={`keycap-${code}`}
                    data-has-action={has ? 'true' : 'false'}
                    aria-pressed={picked === code}
                    onClick={() => setPicked(code)}
                    style={{
                      minWidth: code === 'Space' ? '90px' : '42px',
                      height: '42px',
                      borderRadius: '6px',
                      border: picked === code ? '2px solid #2563eb' : '1px solid #cbd5e1',
                      backgroundColor: has ? '#bfdbfe' : '#f8fafc',
                      color: has ? '#0f172a' : '#94a3b8',
                      cursor: 'pointer',
                      fontSize: '0.85rem',
                    }}
                  >
                    {keycapText(code)}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <div data-testid="shortcut-picked" style={{ minHeight: '2.5rem', padding: '0.5rem 0.7rem', backgroundColor: '#f1f5f9', borderRadius: '6px' }}>
          {picked === null ? (
            t('shortcut.pickHint')
          ) : pickedEntries.length === 0 ? (
            t('shortcut.keyNone', { key: keycapText(picked) })
          ) : (
            <ul style={{ margin: 0, paddingLeft: '1.1rem' }}>
              {pickedEntries.map((e, i) => (
                <li key={i}>
                  <b>{chordText(e)}</b> — {label(e.action)}
                </li>
              ))}
            </ul>
          )}
        </div>

        <h4 style={{ margin: 0, color: '#0f172a' }}>{t('shortcut.listTitle', { mode: t(`mode.${mode}`) })}</h4>
        <ul data-testid="shortcut-list" style={{ margin: 0, paddingLeft: 0, listStyle: 'none', columns: 2, columnGap: '1.5rem' }}>
          {entriesForMode(mode).map((e, i) => (
            <li key={i} style={{ breakInside: 'avoid', padding: '1px 0' }}>
              <b>{chordText(e)}</b> — {label(e.action)}
            </li>
          ))}
        </ul>

          </>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
          <button type="button" data-testid="shortcuts-print" title={t('shortcut.printHint')} onClick={() => printKeyboardSheet(t, language)} style={{ ...BUTTON, color: '#0f766e', borderColor: '#0f766e' }}>
            {t('shortcut.print')}
          </button>
          <button type="button" data-testid="shortcuts-close" onClick={onClose} style={BUTTON}>
            {t('shortcut.close')}
          </button>
        </div>
      </div>
    </div>
  );
};
