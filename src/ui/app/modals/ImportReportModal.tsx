// SPDX-License-Identifier: GPL-3.0-or-later
import React from 'react';
import { useI18n } from '../../i18n';
import type { ImportIssue } from '../../../io/musicxml/import';

export interface ImportReportModalProps {
  issues: ImportIssue[] | null;
  onClose: () => void;
}

/** Lists what the MusicXML import could not take over; nothing is dropped without being named here. */
export const ImportReportModal: React.FC<ImportReportModalProps> = ({ issues, onClose }) => {
  const { t } = useI18n();
  if (!issues || issues.length === 0) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid="import-report-dialog"
      style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}
      onClick={onClose}
    >
      <div
        style={{ backgroundColor: '#ffffff', borderRadius: '8px', padding: '1.5rem', width: '520px', maxWidth: '92vw', maxHeight: '80vh', overflow: 'auto', boxShadow: '0 20px 40px rgba(15, 23, 42, 0.3)', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#0f172a' }}>{t('dialog.import.title')}</h3>
        <p style={{ margin: 0, color: '#475569', fontSize: '0.9rem' }}>{t('dialog.import.intro')}</p>
        <ul data-testid="import-report-list" style={{ margin: 0, paddingLeft: '1.2rem', color: '#0f172a', fontSize: '0.9rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
          {issues.map((i) => (
            <li key={i.code} data-testid={`import-issue-${i.code}`}>
              {t(`import.issue.${i.code}`)}
              <span style={{ color: '#64748b' }}>
                {' '}
                ({t('dialog.import.count').replace('{n}', String(i.count))}
                {i.where ? `, ${t('dialog.import.where').replace('{where}', i.where)}` : ''}
                {i.detail ? `: ${i.detail}` : ''})
              </span>
            </li>
          ))}
        </ul>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" data-testid="import-report-close" onClick={onClose} style={{ padding: '0.4rem 0.9rem', border: '1px solid #cbd5e1', borderRadius: '6px', backgroundColor: '#ffffff', cursor: 'pointer' }}>
            {t('dialog.import.close')}
          </button>
        </div>
      </div>
    </div>
  );
};
