// SPDX-License-Identifier: GPL-3.0-or-later
import React, { useEffect } from 'react';
import { APP_VERSION } from '../../../version';
import { useI18n } from '../../i18n';
import { isEscapeEvent } from '../../keymap';
import { APP_FULL_NAME, APP_LICENSE, APP_NAME, OWNER_NAME, REPO_URL, THIRD_PARTY } from '../aboutData';

export interface AboutModalProps {
  isOpen: boolean;
  onClose: () => void;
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

/** About dialog (M14b-1): the program, its licence, who made it, and the parts it is built on. */
export const AboutModal: React.FC<AboutModalProps> = ({ isOpen, onClose }) => {
  const { t } = useI18n();
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e: KeyboardEvent): void => {
      if (isEscapeEvent(e)) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);
  if (!isOpen) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid="modal-about"
      style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}
    >
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '8px',
          padding: '1.5rem',
          width: '760px',
          maxWidth: '92vw',
          maxHeight: '88vh',
          overflowY: 'auto',
          boxShadow: '0 20px 25px -5px rgba(0,0,0,0.15)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.8rem',
          color: '#334155',
          fontSize: '0.9rem',
        }}
      >
        <h3 style={{ margin: 0, fontSize: '1.3rem', color: '#0f172a' }} data-testid="about-name">
          {APP_NAME} <span style={{ fontSize: '0.9rem', fontWeight: 400, color: '#64748b' }}>{t('about.version', { version: APP_VERSION })}</span>
        </h3>
        <div style={{ color: '#475569' }}>{APP_FULL_NAME}</div>
        <div data-testid="about-license">{t('about.license', { license: APP_LICENSE })}</div>
        <div data-testid="about-owner">{t('about.madeBy', { name: OWNER_NAME })}</div>
        <div data-testid="about-dedication" style={{ fontStyle: 'italic' }}>
          {t('about.dedication')}
        </div>
        <div>
          <a href={REPO_URL} target="_blank" rel="noopener noreferrer" data-testid="about-repo" style={{ color: '#2563eb' }}>
            {REPO_URL}
          </a>
        </div>
        <h4 style={{ margin: '0.4rem 0 0', fontSize: '0.95rem', color: '#0f172a' }}>{t('about.thirdParty')}</h4>
        <ul data-testid="about-third-party" style={{ margin: 0, paddingLeft: '1.1rem', fontSize: '0.82rem', color: '#475569', columnCount: 3, columnGap: '1.5rem' }}>
          {THIRD_PARTY.map((p) => (
            <li key={p.name}>
              {p.name} <span style={{ color: '#94a3b8' }}>({p.license})</span>
            </li>
          ))}
        </ul>
        <div style={{ fontSize: '0.8rem', color: '#64748b' }}>{t('about.thirdPartyNote')}</div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', position: 'sticky', bottom: '-1.5rem', backgroundColor: '#ffffff', padding: '0.6rem 0 1.5rem', margin: '0 0 -1.5rem' }}>
          <button type="button" data-testid="btn-about-close" onClick={onClose} style={BUTTON}>
            {t('about.close')}
          </button>
        </div>
      </div>
    </div>
  );
};
