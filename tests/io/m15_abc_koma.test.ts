// SPDX-License-Identifier: GPL-3.0-or-later
// M15-4: koma values in ABC files. ABC 2.1 has no koma sign, so the notes are the nearest semitone and the exact values
// travel in `%%milasi:koma` directives (docs/design/m15-abc-koma.md).
import { describe, expect, it } from 'vitest';
import { exportAbc } from '../../src/io/abc/export';
import { importAbc } from '../../src/io/abc/import';
import { sameAlter } from '../../src/turkish/koma';
import { buildFolkPhrase, folkNotes } from '../fixtures/halkOrnekOriginal';
import { buildRastPhrase, rastNotes } from '../fixtures/rastOrnekOriginal';

const alters = (notes: ReturnType<typeof folkNotes>): number[] => notes.map((n) => n.pitches[0].alter);
const same = (a: number[], b: number[]): boolean => a.length === b.length && a.every((x, i) => sameAlter(x, b[i]));

describe('M15-4: koma data in ABC', () => {
  it('AK1: the folk phrase comes back with the same pitches, key alters and sign set', () => {
    const score = buildFolkPhrase();
    const back = importAbc(exportAbc(score)).score;
    expect(same(alters(folkNotes(back)), alters(folkNotes(score)))).toBe(true);
    expect(back.meta.signSet).toBe('folk');
    expect(back.measures.every((m) => m.keyAlters !== undefined && sameAlter(m.keyAlters.B ?? 0, score.measures[0].keyAlters?.B ?? 9))).toBe(true);
  });

  it('AK2: the Rast phrase comes back with the same key alters', () => {
    const score = buildRastPhrase();
    const back = importAbc(exportAbc(score)).score;
    expect(same(alters(rastNotes(back)), alters(rastNotes(score)))).toBe(true);
    back.measures.forEach((m, i) => {
      const want = score.measures[i].keyAlters ?? {};
      expect(Object.keys(m.keyAlters ?? {}).sort()).toEqual(Object.keys(want).sort());
      for (const [k, v] of Object.entries(want)) expect(sameAlter((m.keyAlters as Record<string, number>)[k], v as number)).toBe(true);
    });
  });

  it('AK3: the ABC notes themselves are plain, and the file says that komas were rounded', () => {
    const text = exportAbc(buildFolkPhrase());
    expect(text).toMatch(/^% MiLaSi: \d+ koma note\(s\) are written as the nearest semitone/m);
    expect(text).toMatch(/^%%milasi:koma 1 sign=folk/m);
  });

  it('AK4: a score without komas gets no koma lines', () => {
    const text = exportAbc(importAbc('X:1\nT:t\nM:4/4\nL:1/4\nK:C\nCDEF|\n').score);
    expect(text).not.toMatch(/milasi:koma/);
  });

  it('AK5: a file edited by hand (notes changed) ignores the koma data with one report line and does not crash', () => {
    const edited = exportAbc(buildFolkPhrase())
      .split('\n')
      .map((l) => (/^%%milasi:koma note/.test(l) ? l.replace(/ [A-G]\d /, ' C1 ') : l))
      .join('\n');
    const res = importAbc(edited);
    expect(res.issues.some((i) => i.code === 'abc-koma-data-ignored')).toBe(true);
    expect(res.score.meta.signSet).toBeUndefined();
  });

  it('AK6: broken koma lines are ignored with a report and never throw', () => {
    const base = 'X:1\nT:t\nM:4/4\nL:1/4\n';
    for (const bad of ['%%milasi:koma note x', '%%milasi:koma key 1 H=9', '%%milasi:koma note 1 99.0 C4 0.4', '%%milasi:koma nonsense']) {
      const res = importAbc(`${base}${bad}\nK:C\nCDEF|\n`);
      expect(res.issues.some((i) => i.code === 'abc-koma-data-ignored')).toBe(true);
    }
  });

  it('AK7: the koma lines do not add the generic directive-ignored report', () => {
    const res = importAbc(exportAbc(buildFolkPhrase()));
    expect(res.issues.some((i) => i.code === 'abc-directive')).toBe(false);
  });
});
