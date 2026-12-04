// SPDX-License-Identifier: GPL-3.0-or-later
// M14-2: the static SVG renderer (page view, print, export) draws figured bass and pedals.
import { describe, expect, it } from 'vitest';
import { validateScore } from '../../src/core/validate';
import { layoutScore } from '../../src/layout/layoutScore';
import { renderSvgToString } from '../../src/render/renderSvg';
import { getGalleryCases } from '../../src/ui/galleryCases';

describe('M14-2: figured bass and pedals in the SVG', () => {
  it('BR1: the gallery card for figured bass and pedals is valid and draws every figure and pedal sign', () => {
    const card = getGalleryCases().find((c) => c.id === 'figured-bass-pedal');
    expect(card).toBeDefined();
    const score = (card as NonNullable<typeof card>).build();
    expect(validateScore(score).filter((p) => p.severity === 'error')).toEqual([]);
    const svg = renderSvgToString(layoutScore(score, { width: 70 }), { staffSpacePx: 10 });
    for (const g of ['figbass6', 'figbass4', 'figbass3', 'figbassSharp', 'figbass7', 'figbassPlus', 'figbass6Raised', 'figbass5', 'keyboardPedalPed', 'keyboardPedalUp']) {
      expect(svg).toContain(`href="#glyph-${g}"`);
    }
    expect(svg).toContain('data-id="');
  });
});
