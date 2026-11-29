// SPDX-License-Identifier: GPL-3.0-or-later
import React, { useEffect, useState } from 'react';
import type { PageSetup, PaperSize } from '../../../core/model';
import { pageSetupProblems } from '../../../core/pageSetup';
import { useI18n } from '../../i18n';

export interface PageSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** The page setup in force (the defaults when the score has none). */
  setup: PageSetup;
  onSave: (setup: PageSetup) => void;
}

const PAPERS: PaperSize[] = ['A4', 'A5', 'Letter', 'custom'];

export const PageSetupModal: React.FC<PageSetupModalProps> = ({ isOpen, onClose, setup, onSave }) => {
  const { t } = useI18n();
  const [draft, setDraft] = useState<PageSetup>(setup);
  useEffect(() => {
    if (isOpen) setDraft(setup);
  }, [isOpen, setup]);
  if (!isOpen) return null;

  const num = (v: string): number => (v.trim() === '' ? Number.NaN : Number(v.replace(',', '.')));
  const setMargin = (side: 'top' | 'bottom' | 'left' | 'right', v: string): void =>
    setDraft({ ...draft, marginsMm: { ...draft.marginsMm, [side]: num(v) } });
  const problems = pageSetupProblems(draft);
  const field = { display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.85rem', color: '#475569' } as const;
  const input = { padding: '0.35rem 0.5rem', border: '1px solid #cbd5e1', borderRadius: '6px', width: '100%', boxSizing: 'border-box' } as const;

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid="page-setup-dialog"
      style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}
    >
      <div style={{ backgroundColor: '#ffffff', borderRadius: '8px', padding: '1.5rem', width: '400px', maxWidth: '90vw', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.15)', display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
        <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#0f172a' }}>{t('dialog.pageSetup.title')}</h3>
        <label style={field}>
          {t('dialog.pageSetup.paper')}
          <select data-testid="page-setup-paper" value={draft.paper} onChange={(e) => setDraft({ ...draft, paper: e.target.value as PaperSize, ...(e.target.value === 'custom' ? { widthMm: draft.widthMm ?? 210, heightMm: draft.heightMm ?? 297 } : {}) })} style={input}>
            {PAPERS.map((p) => (
              <option key={p} value={p}>{p === 'custom' ? t('dialog.pageSetup.custom') : p}</option>
            ))}
          </select>
        </label>
        {draft.paper === 'custom' && (
          <div style={{ display: 'flex', gap: '0.75rem' }}>
            <label style={{ ...field, flex: 1 }}>
              {t('dialog.pageSetup.width')}
              <input data-testid="page-setup-width" type="text" inputMode="decimal" value={Number.isNaN(draft.widthMm) ? '' : String(draft.widthMm ?? '')} onChange={(e) => setDraft({ ...draft, widthMm: num(e.target.value) })} style={input} />
            </label>
            <label style={{ ...field, flex: 1 }}>
              {t('dialog.pageSetup.height')}
              <input data-testid="page-setup-height" type="text" inputMode="decimal" value={Number.isNaN(draft.heightMm) ? '' : String(draft.heightMm ?? '')} onChange={(e) => setDraft({ ...draft, heightMm: num(e.target.value) })} style={input} />
            </label>
          </div>
        )}
        <label style={field}>
          {t('dialog.pageSetup.orientation')}
          <select data-testid="page-setup-orientation" value={draft.orientation} onChange={(e) => setDraft({ ...draft, orientation: e.target.value === 'landscape' ? 'landscape' : 'portrait' })} style={input}>
            <option value="portrait">{t('dialog.pageSetup.portrait')}</option>
            <option value="landscape">{t('dialog.pageSetup.landscape')}</option>
          </select>
        </label>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
          {(['top', 'bottom', 'left', 'right'] as const).map((side) => (
            <label key={side} style={field}>
              {t(`dialog.pageSetup.margin.${side}`)}
              <input data-testid={`page-setup-margin-${side}`} type="text" inputMode="decimal" value={Number.isNaN(draft.marginsMm[side]) ? '' : String(draft.marginsMm[side])} onChange={(e) => setMargin(side, e.target.value)} style={input} />
            </label>
          ))}
        </div>
        <label style={field}>
          {t('dialog.pageSetup.staffHeight')}
          <input data-testid="page-setup-staff-height" type="text" inputMode="decimal" value={Number.isNaN(draft.staffHeightMm) ? '' : String(draft.staffHeightMm)} onChange={(e) => setDraft({ ...draft, staffHeightMm: num(e.target.value) })} style={input} />
        </label>
        {problems.length > 0 && (
          <div data-testid="page-setup-problem" role="alert" style={{ fontSize: '0.8rem', color: '#b91c1c' }}>
            {t('dialog.pageSetup.invalid')}
          </div>
        )}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
          <button type="button" data-testid="page-setup-cancel" onClick={onClose} style={{ padding: '0.4rem 0.9rem' }}>
            {t('dialog.cancel')}
          </button>
          <button type="button" data-testid="page-setup-save" disabled={problems.length > 0} onClick={() => onSave(draft)} style={{ padding: '0.4rem 0.9rem', fontWeight: 600 }}>
            {t('dialog.pageSetup.save')}
          </button>
        </div>
      </div>
    </div>
  );
};
