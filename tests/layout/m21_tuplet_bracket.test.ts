// SPDX-License-Identifier: GPL-3.0-or-later
// M21a: tuplet brackets for groups that are not fully beamed, and tuplet ratios other than 3:2.
// See docs/design/m21-tuplets.md.
import { describe, expect, it } from 'vitest';
import { createEmptyScore, createPitch } from '../../src/core/factory';
import { advanceCursor, enterNote, planEnter, ScoreCursor } from '../../src/core/input';
import type { BaseDurationType, Score } from '../../src/core/model';
import { validateScore } from '../../src/core/validate';
import { layoutScore } from '../../src/layout/layoutScore';
import { buildNoteheadIndex, layoutTuplets, layoutTupletBrackets } from '../../src/layout/notations';
import { durationTicks } from '../../src/core/time';

function group(baseType: BaseDurationType, tuplet: { actual: number; normal: number }, step: 'C' | 'E' = 'C', octave = 4): Score {
  let score = createEmptyScore({ numMeasures: 1 });
  const cursor0: ScoreCursor = { staffId: score.parts[0].staves[0].id, voiceIndex: 1, measureId: score.measures[0].id, tick: 0 };
  score = enterNote(cursor0, { baseType, pitch: createPitch(step, octave, 0), tuplet }).apply(score);
  return score;
}
function shown(score: Score) {
  const layout = layoutScore(score, { width: 70 });
  const index = buildNoteheadIndex(layout);
  return { numbers: layoutTuplets(score, layout, index), brackets: layoutTupletBrackets(score, layout, index) };
}
const T32 = { actual: 3, normal: 2 };

describe('M21a: tuplet brackets and ratios', () => {
  it('TB1: a fully beamed group of notes has the number alone, no bracket', () => {
    // the first entry makes a complete group: one note and two rests; a group with rests is bracketed, so beam it with notes
    let score = createEmptyScore({ numMeasures: 1 });
    let cursor: ScoreCursor = { staffId: score.parts[0].staves[0].id, voiceIndex: 1, measureId: score.measures[0].id, tick: 0 };
    for (let i = 0; i < 3; i++) {
      score = enterNote(cursor, { baseType: '16th', pitch: createPitch('C', 4, 0), tuplet: T32 }).apply(score);
      cursor = advanceCursor(score, cursor, 160);
    }
    const { numbers, brackets } = shown(score);
    expect(numbers).toHaveLength(1);
    expect(brackets).toHaveLength(0);
  });

  it('TB2: a group with rests gets a bracket and the number moves into its gap', () => {
    const { numbers, brackets } = shown(group('16th', T32));
    expect(numbers).toHaveLength(1);
    expect(brackets).toHaveLength(1);
    expect(brackets[0].d).toContain('H');
    // the number is centred on the bracket line, which lies above stems that point up
    expect(numbers[0].y).toBeLessThan(2);
  });

  it('TB3: a quarter-note triplet is bracketed, below the notes when the stems point down', () => {
    const { brackets, numbers } = shown(group('quarter', T32, 'E', 5));
    expect(brackets).toHaveLength(1);
    expect(numbers[0].y).toBeGreaterThan(4);
  });

  it('TB4: a score with no tuplets draws no brackets', () => {
    expect(shown(createEmptyScore({ numMeasures: 1 })).brackets).toHaveLength(0);
  });

  it('TB5: 5:4, 6:4, 4:3 and 2:3 groups fill their time exactly and validate', () => {
    for (const [actual, normal] of [[5, 4], [6, 4], [4, 3], [2, 3]] as const) {
      const score = group('16th', { actual, normal });
      const events = score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events.filter((e) => e.tuplet);
      expect(events).toHaveLength(actual);
      expect(events.reduce((n, e) => n + e.duration, 0)).toBe(durationTicks('16th') * normal);
      expect(validateScore(score).filter((p) => p.severity === 'error')).toEqual([]);
      expect(shown(score).numbers[0].glyph).toBe(`tuplet${actual}`);
    }
  });

  it('TB6: a ratio that does not fall on the tick grid (7:4) is refused', () => {
    const score = createEmptyScore({ numMeasures: 1 });
    const cursor: ScoreCursor = { staffId: score.parts[0].staves[0].id, voiceIndex: 1, measureId: score.measures[0].id, tick: 0 };
    const plan = planEnter(score, cursor, { kind: 'note', baseType: '16th', pitch: createPitch('C', 4, 0), tuplet: { actual: 7, normal: 4 } });
    expect(plan.ok).toBe(false);
    expect(planEnter(score, cursor, { kind: 'note', baseType: '16th', pitch: createPitch('C', 4, 0), tuplet: { actual: 5, normal: 4 } }).ok).toBe(true);
  });
});
