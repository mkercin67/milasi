// SPDX-License-Identifier: GPL-3.0-or-later
// M19: multi-measure rests. A view setting: runs of two or more empty measures are drawn as one bar with a number; the
// score itself is not changed. See docs/design/m19-multi-measure-rests.md.
import { describe, expect, it } from 'vitest';
import { createEmptyScore, createNote, createPitch } from '../../src/core/factory';
import type { Score } from '../../src/core/model';
import { setMultiMeasureRests } from '../../src/core/structureCommands';
import { validateScore } from '../../src/core/validate';
import { deserializeScore, serializeScore } from '../../src/io/json';
import { layoutScore } from '../../src/layout/layoutScore';

function empty(measures: number, on = true): Score {
  let score = createEmptyScore({ measures });
  if (on) score = setMultiMeasureRests(true).apply(score);
  return structuredClone(score);
}
function putNote(score: Score, index: number): void {
  score.parts[0].staves[0].measures[score.measures[index].id].voices[0].events = [createNote({ pitches: [createPitch('C', 5, 0)], baseType: 'whole' })];
}
const shown = (score: Score): { measures: number; counts: string[]; bars: number } => {
  const res = layoutScore(score, { width: 900 });
  const items = res.systems.flatMap((s) => s.items);
  return {
    measures: res.systems.flatMap((s) => s.measureIds ?? []).length,
    counts: items.filter((it) => it.kind === 'text' && /^\d+$/.test(it.text ?? '') && it.fontWeight === 'bold').map((it) => it.text as string),
    bars: items.filter((it) => it.kind === 'line' && it.id.endsWith('-mmr-l')).length,
  };
};

describe('M19: multi-measure rests', () => {
  it('MR1: off (default), every empty measure is drawn and there is no count', () => {
    expect(shown(empty(6, false))).toEqual({ measures: 6, counts: [], bars: 0 });
  });

  it('MR2: on, six empty measures become one bar with the number 6', () => {
    expect(shown(empty(6))).toEqual({ measures: 1, counts: ['6'], bars: 1 });
  });

  it('MR3: a measure with a note splits the run (2, the note, 3)', () => {
    const score = empty(6);
    putNote(score, 2);
    expect(shown(score)).toEqual({ measures: 3, counts: ['2', '3'], bars: 2 });
  });

  it('MR4: one empty measure between others is drawn as an ordinary rest', () => {
    const score = empty(3);
    putNote(score, 0);
    putNote(score, 2);
    expect(shown(score)).toEqual({ measures: 3, counts: [], bars: 0 });
  });

  it('MR5: a repeat sign ends the run and tempo, rehearsal marks and key changes start a new one', () => {
    const a = empty(6);
    a.measures[2].repeatEnd = true;
    expect(shown(a)).toEqual({ measures: 2, counts: ['3', '3'], bars: 2 });
    const b = empty(6);
    b.measures[3].rehearsal = 'B';
    expect(shown(b)).toEqual({ measures: 3, counts: ['3', '2'], bars: 2 });
    const c = empty(6);
    for (let i = 3; i < 6; i++) c.measures[i].keySig = 2;
    expect(shown(c)).toEqual({ measures: 2, counts: ['3', '3'], bars: 2 });
  });

  it('MR6: the score is not changed by the layout, and the setting survives JSON and validates', () => {
    const score = empty(6);
    layoutScore(score, { width: 900 });
    expect(score.measures).toHaveLength(6);
    expect(score.measures.some((m) => m.multiRestCount !== undefined)).toBe(false);
    expect(deserializeScore(serializeScore(score)).layoutSettings?.multiMeasureRests).toBe(true);
    expect(validateScore(score).filter((p) => p.severity === 'error')).toEqual([]);
    const off = setMultiMeasureRests(false).apply(score);
    expect(off.layoutSettings).toBeUndefined();
    (score.layoutSettings as { multiMeasureRests?: unknown }).multiMeasureRests = false;
    expect(validateScore(score).some((p) => p.code === 'invalid-multi-measure-rests')).toBe(true);
  });
});
