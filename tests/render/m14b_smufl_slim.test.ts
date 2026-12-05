// SPDX-License-Identifier: GPL-3.0-or-later
// M14b-3: the slim SMuFL data (what the program loads) says the same as the full files it was made from.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import slim from '../../src/fonts/smufl_slim.json';

const read = (file: string): Record<string, unknown> =>
  JSON.parse(readFileSync(`src/fonts/${file}`, 'utf8')) as Record<string, unknown>;

describe('M14b-3 slim SMuFL data', () => {
  it('SL1: codepoints, widths, anchors, boxes and defaults equal the full files', () => {
    const names = read('glyphnames.json') as Record<string, { codepoint?: string }>;
    const meta = read('bravura_metadata.json');
    const codepoints: Record<string, string> = {};
    for (const [name, entry] of Object.entries(names)) if (entry.codepoint) codepoints[name] = entry.codepoint;
    expect(slim.codepoints).toEqual(codepoints);
    expect(slim.advanceWidths).toEqual(meta.glyphAdvanceWidths);
    expect(slim.anchors).toEqual(meta.glyphsWithAnchors ?? {});
    expect(slim.bBoxes).toEqual(meta.glyphBBoxes ?? {});
    expect(slim.engravingDefaults).toEqual(meta.engravingDefaults ?? {});
  });
});
