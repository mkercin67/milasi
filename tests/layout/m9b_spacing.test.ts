// SPDX-License-Identifier: GPL-3.0-or-later
// Note spacing: the room of a column follows a power law of its duration, with a minimum, instead of 3.5 sp + 2 sp per quarter.
import { describe, expect, it } from 'vitest';
import { createEmptyScore, createNote, createPitch } from '../../src/core/factory';
import { columnSpacing } from '../../src/layout/layoutPrimitives';
import { layoutScore } from '../../src/layout/layoutScore';

describe('note spacing', () => {
  it('NS1: longer notes get more room, fast notes never less than the minimum, a quarter note about four staff spaces', () => {
    expect(columnSpacing(1)).toBeCloseTo(4, 5);
    expect(columnSpacing(2)).toBeGreaterThan(columnSpacing(1));
    expect(columnSpacing(4)).toBeGreaterThan(columnSpacing(2));
    expect(columnSpacing(0.5)).toBeLessThan(columnSpacing(1));
    expect(columnSpacing(0.25)).toBeGreaterThanOrEqual(2.2);
    expect(columnSpacing(0.0625)).toBe(columnSpacing(0.25));
  });

  it('NS2: a bar of sixteen sixteenth notes is under half as wide as the old 4 sp per sixteenth (64 sp)', () => {
    let score = createEmptyScore({ numMeasures: 1 });
    const notes = Array.from({ length: 16 }, () => createNote({ pitches: [createPitch('C', 5, 0)], baseType: '16th' }));
    score = structuredClone(score);
    score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = notes;
    const first = layoutScore(score, { width: 200 }).systems[0];
    const xs = first.items.filter((it) => it.id.endsWith('-stem')).map((it) => it.x);
    expect(xs).toHaveLength(16);
    expect(xs[15] - xs[0]).toBeLessThan(15 * 2.6);
  });
});
