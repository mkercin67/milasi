// SPDX-License-Identifier: GPL-3.0-or-later
// M9b-7: the continuous view takes its width from the scrolling area, so a window that was once narrow does not keep
// one or two measures per system for good.
import { describe, expect, it } from 'vitest';
import { layoutScore } from '../../src/layout/layoutScore';
import { scoreWidthPx } from '../../src/ui/scoreView/useScoreVirtualization';
import { buildClarinetPianoPhrase } from '../fixtures/clarinetPianoOriginal';

describe('M9b-7: continuous view width', () => {
  it('VW1: a wide window gives up to 1800 pixels (M16-2) and a narrow one gives less, and both can grow back', () => {
    expect(scoreWidthPx(3000)).toBe(1800);
    expect(scoreWidthPx(1900)).toBe(1740);
    expect(scoreWidthPx(1160)).toBe(1000);
    expect(scoreWidthPx(800)).toBe(640);
    expect(scoreWidthPx(1900)).toBeGreaterThan(scoreWidthPx(800));
    expect(scoreWidthPx(100)).toBeLessThanOrEqual(0);
  });

  it('VW2: at a width of 100 staff spaces the four-measure phrase for clarinet and piano is one system', () => {
    expect(layoutScore(buildClarinetPianoPhrase(), { width: 100 }).systems).toHaveLength(1);
  });
});
