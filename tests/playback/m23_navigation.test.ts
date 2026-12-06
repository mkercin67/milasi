// SPDX-License-Identifier: GPL-3.0-or-later
// M23: segno, coda, Fine, To Coda, D.C. and D.S.: marks, drawing, validation and playback order.
// See docs/design/m23-navigation.md.
import { describe, expect, it } from 'vitest';
import { createEmptyScore, createNote, createPitch } from '../../src/core/factory';
import type { JumpType, Score } from '../../src/core/model';
import { toggleNavigation } from '../../src/core/structureCommands';
import { validateScore } from '../../src/core/validate';
import { deserializeScore, serializeScore } from '../../src/io/json';
import { layoutScore } from '../../src/layout/layoutScore';
import { expandRepeats } from '../../src/playback/repeats';
import { buildSchedule } from '../../src/playback/schedule';

type Key = 'segno' | 'coda' | 'fine' | 'toCoda' | JumpType;

/** A score of `n` measures, each with one whole note, and the given marks: [measure index, key]. */
function make(n: number, marks: Array<[number, Key]>): Score {
  let score = structuredClone(createEmptyScore({ measures: n }));
  score.measures.forEach((m) => {
    score.parts[0].staves[0].measures[m.id].voices[0].events = [createNote({ pitches: [createPitch('C', 5, 0)], baseType: 'whole' })];
  });
  for (const [i, key] of marks) score = toggleNavigation(score.measures[i].id, key).apply(score);
  return structuredClone(score); // the command result is frozen; tests may add repeat signs and endings
}
const order = (s: Score): number[] => expandRepeats(s).map((e) => e.measureIndex);

describe('M23: navigation marks', () => {
  it('NV1: the command adds and removes marks; a second jump replaces the first; clear removes everything', () => {
    let s = make(2, []);
    const id = s.measures[0].id;
    s = toggleNavigation(id, 'segno').apply(s);
    s = toggleNavigation(id, 'dc').apply(s);
    expect(s.measures[0].navigation).toEqual({ segno: true, jump: 'dc' });
    s = toggleNavigation(id, 'dsAlCoda').apply(s);
    expect(s.measures[0].navigation?.jump).toBe('dsAlCoda');
    s = toggleNavigation(id, 'dsAlCoda').apply(s);
    expect(s.measures[0].navigation).toEqual({ segno: true });
    s = toggleNavigation(id, 'segno').apply(s);
    expect(s.measures[0].navigation).toBeUndefined();
    s = toggleNavigation(id, 'fine').apply(s);
    expect(toggleNavigation(id, 'clear').apply(s).measures[0].navigation).toBeUndefined();
  });

  it('NV2: D.C. al Fine plays back to the start and stops at the Fine', () => {
    expect(order(make(4, [[1, 'fine'], [3, 'dcAlFine']]))).toEqual([0, 1, 2, 3, 0, 1]);
  });

  it('NV3: D.S. al Coda goes to the segno, leaves at To Coda for the coda', () => {
    expect(order(make(5, [[0, 'segno'], [1, 'toCoda'], [2, 'dsAlCoda'], [3, 'coda']]))).toEqual([0, 1, 2, 0, 1, 3, 4]);
  });

  it('NV4: a plain D.C. plays the piece again and ends with the measure that carries it', () => {
    expect(order(make(4, [[3, 'dc']]))).toEqual([0, 1, 2, 3, 0, 1, 2, 3]);
  });

  it('NV5: repeats are taken before the jump and not after it', () => {
    const s = make(3, [[2, 'dc']]);
    s.measures[0].repeatStart = true;
    s.measures[1].repeatEnd = true;
    expect(order(s)).toEqual([0, 1, 0, 1, 2, 0, 1, 2]);
  });

  it('NV6: after the jump the first ending is left out', () => {
    const s = make(4, [[3, 'dc']]);
    s.measures[1].volta = { number: 1 } as never;
    s.measures[1].repeatEnd = true;
    s.measures[2].volta = { number: 2 } as never;
    expect(order(s)).toEqual([0, 1, 0, 2, 3, 0, 2, 3]);
  });

  it('NV7: a score without jumps plays as before, and the schedule follows the jump', () => {
    expect(order(make(3, []))).toEqual([0, 1, 2]);
    expect(buildSchedule(make(2, [])).notes).toHaveLength(2);
    expect(buildSchedule(make(2, [[1, 'dc']])).notes).toHaveLength(4);
  });

  it('NV8: the signs and the texts are drawn; a score without marks draws none', () => {
    const items = (s: Score) => layoutScore(s, { width: 900 }).systems.flatMap((sys) => sys.items).filter((i) => i.type === 'navigation');
    const s = make(4, [[0, 'segno'], [1, 'coda'], [2, 'toCoda'], [3, 'dsAlCoda']]);
    const got = items(s);
    expect(got.filter((i) => i.kind === 'glyph').map((i) => i.glyph).sort()).toEqual(['coda', 'segno']);
    expect(got.filter((i) => i.kind === 'text').map((i) => i.text).sort()).toEqual(['D.S. al Coda', 'To Coda ⊕']);
    expect(items(make(4, []))).toHaveLength(0);
  });

  it('NV9: missing targets are warnings, a bad value is an error, and the marks survive JSON', () => {
    const lonely = make(3, [[2, 'dsAlFine']]);
    const codes = validateScore(lonely).map((p) => p.code);
    expect(codes).toEqual(expect.arrayContaining(['navigation-no-segno', 'navigation-no-fine']));
    expect(validateScore(lonely).every((p) => p.severity !== 'error')).toBe(true);
    const good = make(3, [[0, 'segno'], [1, 'fine'], [2, 'dsAlFine']]);
    expect(validateScore(good).filter((p) => p.code.startsWith('navigation'))).toEqual([]);
    expect(deserializeScore(serializeScore(good)).measures[2].navigation).toEqual({ jump: 'dsAlFine' });
    const bad = structuredClone(good);
    (bad.measures[0].navigation as { jump?: unknown }).jump = 'dal';
    expect(validateScore(bad).some((p) => p.code === 'invalid-navigation')).toBe(true);
  });
});
