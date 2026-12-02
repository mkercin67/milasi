// SPDX-License-Identifier: GPL-3.0-or-later
// M12-2: the static SVG renderer (page view, print, export) draws chord symbols and fingering numbers.
import { describe, expect, it } from 'vitest';
import { createEmptyScore, createNote, createPitch } from '../../src/core/factory';
import { setChordSymbol, setFingering } from '../../src/core/notationCommands';
import { layoutScore } from '../../src/layout/layoutScore';
import { renderSvgToString } from '../../src/render/renderSvg';
import { getGalleryCases } from '../../src/ui/galleryCases';
import { validateScore } from '../../src/core/validate';

describe('M12-2: chord symbols and fingering in the SVG', () => {
  it('CR1: the SVG has the chord symbol text and the fingering glyph of a marked note', () => {
    let score = createEmptyScore({ numMeasures: 1 });
    const notes = [0, 1, 2, 3].map(() => createNote({ pitches: [createPitch('E', 5, 0)], baseType: 'quarter' }));
    score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = notes;
    score = setChordSymbol(notes[0].id, 'D#m').apply(score);
    score = setFingering(notes[1].id, 0, 4).apply(score);
    const svg = renderSvgToString(layoutScore(score, { width: 70 }), { staffSpacePx: 10 });
    expect(svg).toContain('D♯m');
    expect(svg).toContain('href="#glyph-fingering4"');
    expect(svg).toContain(`data-id="${notes[0].id}-chord"`);
    expect(svg).toContain(`data-id="${notes[1].id}-finger-0"`);
  });

  it('CR2: the gallery card for chord symbols and fingering is valid and draws every symbol and digit', () => {
    const card = getGalleryCases().find((c) => c.id === 'chords-fingering');
    expect(card).toBeDefined();
    const score = (card as NonNullable<typeof card>).build();
    expect(validateScore(score).filter((p) => p.severity === 'error')).toEqual([]);
    const svg = renderSvgToString(layoutScore(score, { width: 70 }), { staffSpacePx: 10 });
    for (const text of ['C', 'Dm7', 'G7/B', 'Am', 'F♯m7♭5', 'N.C.']) expect(svg).toContain(`>${text}<`);
    for (const d of ['1', '2', '3', '4', '5']) expect(svg).toContain(`href="#glyph-fingering${d}"`);
  });
});
