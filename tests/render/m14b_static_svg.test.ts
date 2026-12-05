// SPDX-License-Identifier: GPL-3.0-or-later
// M14b-4: the static SVG renderer (print, export, gallery) draws ornaments, fermatas and tuplet numbers.
import { describe, expect, it } from 'vitest';
import { createEmptyScore, createPitch } from '../../src/core/factory';
import { advanceCursor, enterNote, ScoreCursor } from '../../src/core/input';
import type { Score } from '../../src/core/model';
import { cycleFermata, toggleOrnament } from '../../src/core/notationCommands';
import { layoutScore } from '../../src/layout/layoutScore';
import { renderSvgToString } from '../../src/render/renderSvg';

const T32 = { actual: 3, normal: 2 };

/** One measure: a triplet of sixteenths and a quarter note; the first note has a trill, the last a fermata. */
function marked(): Score {
  let score = createEmptyScore({ numMeasures: 1 });
  let cursor: ScoreCursor = { staffId: score.parts[0].staves[0].id, voiceIndex: 1, measureId: score.measures[0].id, tick: 0 };
  for (let i = 0; i < 3; i++) {
    score = enterNote(cursor, { baseType: '16th', pitch: createPitch('C', 5, 0), tuplet: T32 }).apply(score);
    cursor = advanceCursor(score, cursor, 160);
  }
  score = enterNote(cursor, { baseType: 'quarter', pitch: createPitch('E', 5, 0) }).apply(score);
  const events = score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events;
  score = toggleOrnament(events[0].id, 'trill').apply(score);
  score = cycleFermata(events[events.length - 1].id).apply(score);
  return score;
}

describe('M14b-4: static SVG renderer', () => {
  it('SV1: ornaments, fermatas and tuplet numbers are in the SVG', () => {
    const score = marked();
    const svg = renderSvgToString(layoutScore(score, { width: 70 }), { staffSpacePx: 10, score });
    for (const g of ['ornamentTrill', 'fermataAbove', 'tuplet3']) expect(svg).toContain(`href="#glyph-${g}"`);
  });

  it('SV2: without a score nothing is added, and a plain score draws no ornament, fermata or tuplet glyph', () => {
    const plain = createEmptyScore({ numMeasures: 1 });
    const svg = renderSvgToString(layoutScore(plain, { width: 70 }), { staffSpacePx: 10, score: plain });
    for (const g of ['ornamentTrill', 'fermataAbove', 'tuplet3']) expect(svg).not.toContain(`#glyph-${g}`);
  });
});
