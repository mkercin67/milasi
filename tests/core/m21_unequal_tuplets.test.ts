// SPDX-License-Identifier: GPL-3.0-or-later
// M21b: unequal tuplet groups (a quarter and an eighth in a triplet ...). See docs/design/m21-tuplets.md.
import { describe, expect, it } from 'vitest';
import { createEmptyScore, createNote, createPitch } from '../../src/core/factory';
import { enterNote, planEnter, ScoreCursor } from '../../src/core/input';
import type { BaseDurationType, Score, ScoreEvent } from '../../src/core/model';
import { isCompleteTupletSum, tupletRanges } from '../../src/core/tupletGroups';
import { validateScore } from '../../src/core/validate';
import { groupBeams } from '../../src/layout/beams';
import { layoutScore } from '../../src/layout/layoutScore';
import { buildNoteheadIndex, layoutTupletBrackets, layoutTuplets } from '../../src/layout/notations';

const T32 = { actual: 3, normal: 2 };
const pitch = createPitch('E', 5, 0);

function setup() {
  const score = createEmptyScore({ numMeasures: 1 });
  const cursor: ScoreCursor = { staffId: score.parts[0].staves[0].id, voiceIndex: 1, measureId: score.measures[0].id, tick: 0 };
  return { score, cursor };
}
const events = (s: Score): ScoreEvent[] => s.parts[0].staves[0].measures[s.measures[0].id].voices[0].events;
const enter = (s: Score, c: ScoreCursor, tick: number, baseType: BaseDurationType): Score => enterNote({ ...c, tick }, { baseType, pitch, tuplet: T32 }).apply(s);
const ev = (baseType: BaseDurationType, tuplet = T32, start = false) => ({ baseType, dots: 0, tuplet, ...(start ? { tupletStart: true as const } : {}) });

describe('M21b: unequal tuplet groups', () => {
  it('UG1: a group is complete when its written lengths make `actual` equal plain units', () => {
    expect(tupletRanges([ev('quarter'), ev('eighth')]).map((r) => r.complete)).toEqual([true]);
    // without a start mark the first complete prefix ends the group (older and imported scores) ...
    expect(tupletRanges([ev('eighth'), ev('16th'), ev('16th'), ev('eighth')]).map((r) => [r.start, r.end])).toEqual([[0, 2], [2, 4]]);
    // ... with the mark on the first event it is one group of three eighth units
    expect(tupletRanges([ev('eighth', T32, true), ev('16th'), ev('16th'), ev('eighth')]).map((r) => [r.start, r.end, r.complete])).toEqual([[0, 4, true]]);
    expect(tupletRanges([ev('eighth'), ev('eighth'), ev('eighth'), ev('eighth'), ev('eighth'), ev('eighth')]).map((r) => [r.start, r.end])).toEqual([[0, 3], [3, 6]]);
    // three sixteenths do not close a 6:4 group
    const six = { actual: 6, normal: 4 };
    expect(tupletRanges([ev('16th', six), ev('16th', six), ev('16th', six)]).map((r) => r.complete)).toEqual([false]);
    expect(isCompleteTupletSum(3, 1440, 480)).toBe(true);
    expect(isCompleteTupletSum(3, 1200, 240)).toBe(false);
  });

  it('UG2: a quarter entered on the second slot of an eighth triplet takes both rests; the group stays complete', () => {
    const { score, cursor } = setup();
    let s = enter(score, cursor, 0, 'eighth'); // note + two rests, 320 each
    s = enter(s, cursor, 320, 'quarter');
    const group = events(s).filter((e) => e.tuplet);
    expect(group.map((e) => [e.kind, e.baseType, e.duration])).toEqual([['note', 'eighth', 320], ['note', 'quarter', 640]]);
    expect(events(s).reduce((n, e) => n + e.duration, 0)).toBe(3840);
    expect(validateScore(s).filter((p) => p.code.includes('tuplet'))).toEqual([]);
  });

  it('UG3: a shorter value splits the rest: what is left stays a rest of the same ratio', () => {
    const { score, cursor } = setup();
    let s = enter(score, cursor, 0, 'eighth');
    s = enter(s, cursor, 320, '16th');
    const group = events(s).filter((e) => e.tuplet);
    expect(group.map((e) => [e.kind, e.baseType, e.duration])).toEqual([['note', 'eighth', 320], ['note', '16th', 160], ['rest', '16th', 160], ['rest', 'eighth', 320]]);
    expect(events(s).reduce((n, e) => n + e.duration, 0)).toBe(3840);
    expect(validateScore(s).filter((p) => p.code.includes('tuplet'))).toEqual([]);
  });

  it('UG4: a value that runs past the end of the group is refused', () => {
    const { score, cursor } = setup();
    const s = enter(score, cursor, 0, 'eighth');
    const plan = planEnter(s, { ...cursor, tick: 640 }, { kind: 'note', baseType: 'quarter', pitch, tuplet: T32 });
    expect(plan.ok).toBe(false);
  });

  it('UG5: a note slot cannot be refined, only rests can', () => {
    const { score, cursor } = setup();
    let s = enter(score, cursor, 0, 'eighth');
    s = enter(s, cursor, 320, 'eighth'); // second slot is a note now
    const plan = planEnter(s, { ...cursor, tick: 320 }, { kind: 'note', baseType: 'quarter', pitch, tuplet: T32 });
    expect(plan.ok).toBe(false);
  });

  it('UG6: an unequal group of notes is one beam group', () => {
    const notes = [ev('eighth'), ev('16th'), ev('16th'), ev('eighth')].map((x, i) => createNote({ pitches: [pitch], baseType: x.baseType, tuplet: T32, tupletStart: i === 0 }));
    const groups = groupBeams(notes, { num: 4, den: 4 });
    expect(groups.map((g) => g.eventIds.length)).toEqual([4]);
  });

  it('UG7: an unequal group draws one number and one bracket', () => {
    const { score, cursor } = setup();
    let s = enter(score, cursor, 0, 'eighth');
    s = enter(s, cursor, 320, 'quarter');
    const layout = layoutScore(s, { width: 70 });
    const index = buildNoteheadIndex(layout);
    expect(layoutTuplets(s, layout, index)).toHaveLength(1);
    expect(layoutTupletBrackets(s, layout, index)).toHaveLength(1);
  });
});
