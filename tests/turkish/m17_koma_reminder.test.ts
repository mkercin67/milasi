// SPDX-License-Identifier: GPL-3.0-or-later
// M17: the koma reminder. Off (default): a koma sign is drawn once in a bar, as any accidental. On: a later note of the
// same pitch in the bar gets the sign again. Drawing only; the setting is a score field kept in JSON, MusicXML and ABC.
import { describe, expect, it } from 'vitest';
import { createEmptyScore, createNote, createPitch } from '../../src/core/factory';
import type { Score } from '../../src/core/model';
import { setKomaReminder } from '../../src/core/structureCommands';
import { validateScore } from '../../src/core/validate';
import { exportAbc } from '../../src/io/abc/export';
import { importAbc } from '../../src/io/abc/import';
import { deserializeScore, serializeScore } from '../../src/io/json';
import { exportMusicXml } from '../../src/io/musicxml/export';
import { importMusicXml } from '../../src/io/musicxml/import';
import { layoutScore } from '../../src/layout/layoutScore';
import { komaToAlter } from '../../src/turkish/koma';

/** One measure, four quarter notes: B4 with 4 komas flat (an AEU sign), B4 natural-key note, B4 with 2 komas flat again, C5 plain. */
function scoreOf(on: boolean): Score {
  let score = createEmptyScore({ measures: 1 });
  if (on) score = setKomaReminder(true).apply(score);
  score = structuredClone(score);
  const alters = [komaToAlter(-4), komaToAlter(-4), komaToAlter(-4), 0];
  const steps: Array<['B' | 'C', number]> = [['B', 4], ['B', 4], ['B', 4], ['C', 5]];
  score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = steps.map(([s, o], i) =>
    createNote({ pitches: [createPitch(s, o, alters[i])], baseType: 'quarter' })
  );
  return score;
}

const signs = (score: Score): number =>
  layoutScore(score, { width: 900 }).systems[0].items.filter((it) => it.kind === 'glyph' && (it.glyph ?? '').startsWith('accidental') && it.eventId !== undefined).length;

describe('M17: koma reminder', () => {
  it('RM1: off, the sign is drawn once; on, on every note of that pitch (3 times); plain C5 has none', () => {
    expect(signs(scoreOf(false))).toBe(1);
    expect(signs(scoreOf(true))).toBe(3);
  });

  it('RM2: a reminder sign is not a courtesy sign (no parentheses)', () => {
    const list = layoutScore(scoreOf(true), { width: 900 }).systems[0].items;
    expect(list.filter((it) => it.kind === 'glyph' && (it.glyph ?? '').startsWith('accidental') && (it as { courtesy?: boolean }).courtesy === true)).toEqual([]);
  });

  it('RM3: the key signature koma is not repeated: a koma in the key never makes a reminder sign', () => {
    let score = scoreOf(true);
    score = structuredClone(score);
    score.measures[0].keyAlters = { B: komaToAlter(-4) };
    expect(signs(score)).toBe(0);
  });

  it('RM4: the command turns it on and off and the score stays valid', () => {
    const on = setKomaReminder(true).apply(createEmptyScore({ measures: 1 }));
    expect(on.meta.komaReminder).toBe(true);
    expect(validateScore(on).filter((p) => p.severity === 'error')).toEqual([]);
    expect(setKomaReminder(false).apply(on).meta.komaReminder).toBeUndefined();
  });

  it('RM5: the setting survives JSON, MusicXML and ABC', () => {
    const score = scoreOf(true);
    expect(deserializeScore(serializeScore(score)).meta.komaReminder).toBe(true);
    expect(importMusicXml(exportMusicXml(score)).score.meta.komaReminder).toBe(true);
    expect(importAbc(exportAbc(score)).score.meta.komaReminder).toBe(true);
    expect(importMusicXml(exportMusicXml(scoreOf(false))).score.meta.komaReminder).toBeUndefined();
  });

  it('RM6: an invalid value is reported by the validator', () => {
    const score = structuredClone(scoreOf(true));
    (score.meta as { komaReminder?: unknown }).komaReminder = false;
    expect(validateScore(score).some((p) => p.code === 'invalid-koma-reminder')).toBe(true);
  });
});
