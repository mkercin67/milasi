// SPDX-License-Identifier: GPL-3.0-or-later
import React from 'react';
import { getGlyphPath } from '../../render/glyphPaths.generated';
import { KOMA_COUNTS, komaGlyphFor, komaToAlter, type KomaAction } from '../../turkish/koma';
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
  handleButtonClick: (cb: () => void) => (e: React.MouseEvent<HTMLButtonElement>) => void;
}

/** The Turkish koma signs (M15-2): the eight Arel-Ezgi-Uzdilek signs as buttons, shown only while the setting is on. */
export const ToolbarKoma: React.FC<ToolbarKomaProps> = ({ onApplyKoma, handleButtonClick }) => {
  const { t } = useI18n();
  return (
    <span data-testid="koma-toolbar" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.1rem' }}>
      <span style={{ fontSize: '0.75rem', color: '#64748b', marginRight: '0.2rem' }}>{t('toolbar.koma')}</span>
      {KOMA_COUNTS.map((komas) => {
        const glyph = komaGlyphFor(komaToAlter(komas));
        const path = glyph ? getGlyphPath(glyph) : undefined;
        const label = t(`koma.sign.${komas}`);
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
            <svg width="12" height="22" viewBox="-20 -400 420 640" aria-hidden="true">
              <path d={path ?? ''} fill="currentColor" />
            </svg>
          </button>
        );
      })}
    </span>
  );
};
