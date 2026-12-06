// SPDX-License-Identifier: GPL-3.0-or-later
import React from 'react';
import { getGlyphPath } from '../../render/glyphPaths.generated';
import { komaCountsFor, komaGlyphFor, komaToAlter, type KomaAction, type SignSet } from '../../turkish/koma';
import { useI18n } from '../i18n';

const BUTTON_STYLE: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  padding: '0.1rem 0.35rem',
  fontSize: '0.8rem',
  fontWeight: 600,
  backgroundColor: 'transparent',
  color: '#334155',
  border: '1px solid transparent',
  borderRadius: '4px',
  cursor: 'pointer',
};

export interface ToolbarKomaProps {
  onApplyKoma: KomaAction;
  /** The sign set of the score (M15-7): the AEU signs, or the folk digits over a sharp or flat. */
  signSet?: SignSet;
  handleButtonClick: (cb: () => void) => (e: React.MouseEvent<HTMLButtonElement>) => void;
}

/** The Turkish koma signs (M15-2): the eight Arel-Ezgi-Uzdilek signs as buttons, shown only while the setting is on. */
export const ToolbarKoma: React.FC<ToolbarKomaProps> = ({ onApplyKoma, handleButtonClick, signSet = 'aeu' }) => {
  const { t } = useI18n();
  return (
    <span data-testid="koma-toolbar" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.1rem' }}>
      <span style={{ fontSize: '0.75rem', color: '#64748b', marginRight: '0.2rem' }}>{t('toolbar.koma')}</span>
      {komaCountsFor(signSet).map((komas) => {
        const folk = signSet === 'folk';
        const glyph = folk ? undefined : komaGlyphFor(komaToAlter(komas));
        const path = glyph ? getGlyphPath(glyph) : undefined;
        const label = folk ? t(komas > 0 ? 'koma.folk.sharp' : 'koma.folk.flat', { n: Math.abs(komas) }) : t(`koma.sign.${komas}`);
        return (
          <button
            key={komas}
            type="button"
            data-testid={`btn-koma-${komas}`}
            onClick={handleButtonClick(() => onApplyKoma({ type: 'set', komas }))}
            onMouseDown={(e) => e.preventDefault()}
            title={t('koma.buttonTitle', { name: label })}
            aria-label={label}
            style={BUTTON_STYLE}
          >
            {folk ? (
              <span aria-hidden="true" style={{ fontSize: '0.95rem', lineHeight: 1 }}>
                {komas > 0 ? '♯' : '♭'}
                <sup style={{ fontSize: '0.6rem' }}>{Math.abs(komas)}</sup>
              </span>
            ) : (
              <svg width="12" height="22" viewBox="-20 -400 420 640" aria-hidden="true">
                <path d={path ?? ''} fill="currentColor" />
              </svg>
            )}
          </button>
        );
      })}
    </span>
  );
};
