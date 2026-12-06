// SPDX-License-Identifier: GPL-3.0-or-later
// M15-7d: the folk sign set in MusicXML: the flag, the 2 and 3 koma values, the detection in files from elsewhere.
import { describe, expect, it } from 'vitest';
import { createEmptyScore, createNote, createPitch } from '../../src/core/factory';
import type { Score } from '../../src/core/model';
import { setKeyAlters, setScoreSignSet, setScoreTuning } from '../../src/core/structureCommands';
import { exportMusicXml } from '../../src/io/musicxml/export';
import { importMusicXml } from '../../src/io/musicxml/import';
import { isFolkOnlyAlter, readXmlAlter } from '../../src/io/musicxml/keyAltersXml';
import { komaToAlter } from '../../src/turkish/koma';

/** A one-measure score of four quarter notes with the given numbers of komas on B4. */
function scoreOf(komas: readonly number[], folk: boolean): Score {
  let score = createEmptyScore({ measures: 1 });
  if (folk) score = setScoreSignSet('folk').apply(score);
  score = structuredClone(score);
  score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = komas.map((k) =>
    createNote({ pitches: [createPitch('B', 4, komaToAlter(k))], baseType: 'quarter' })
  );
  return score;
}

const alters = (score: Score): number[] =>
  (score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events as Array<{ pitches: Array<{ alter: number }> }>).map((e) => e.pitches[0].alter);

const withoutFlag = (xml: string): string => xml.replace(/<miscellaneous>[\s\S]*?<\/miscellaneous>/, '');

describe('M15-7d folk sign set in MusicXML', () => {
  it('FX1: a folk score writes the flag, an art music score does not, and the flag sits beside the tuning', () => {
    expect(exportMusicXml(scoreOf([1], true))).toContain('name="milasi-sign-set"');
    expect(exportMusicXml(scoreOf([1], false))).not.toContain('milasi-sign-set');
    const both = exportMusicXml(setScoreTuning('aeu').apply(scoreOf([1], true)));
    expect(both).toContain('name="milasi-tuning"');
    expect(both).toContain('name="milasi-sign-set"');
  });

  it('FX2: 1 to 7 komas of a folk score come back exactly, with the sign set and no report of rounding', () => {
    const back = importMusicXml(exportMusicXml(scoreOf([2, 3, 6, 7], true)));
    expect(back.score.meta.signSet).toBe('folk');
    alters(back.score).forEach((a, i) => expect(a).toBeCloseTo(komaToAlter([2, 3, 6, 7][i]!), 9));
    const codes = back.issues.map((i) => i.code);
    expect(codes).not.toContain('alter-rounded');
    expect(codes).not.toContain('sign-set-detected');
  });

  it('FX3: a file with no flag but a 3-koma value is taken as folk music and says so', () => {
    const back = importMusicXml(withoutFlag(exportMusicXml(scoreOf([3, 1], true))));
    expect(back.score.meta.signSet).toBe('folk');
    expect(back.issues.map((i) => i.code)).toContain('sign-set-detected');
    expect(alters(back.score)[0]).toBeCloseTo(komaToAlter(3), 9);
  });

  it('FX4: quarter tones and a file with only the AEU values are not taken as folk music', () => {
    expect(isFolkOnlyAlter(0.5)).toBe(false);
    expect(isFolkOnlyAlter(1.5)).toBe(false);
    expect(isFolkOnlyAlter(-0.432)).toBe(false);
    expect(isFolkOnlyAlter(0.4528)).toBe(true);
    expect(isFolkOnlyAlter(0.6792)).toBe(true);
    expect(isFolkOnlyAlter(komaToAlter(1))).toBe(false);
    expect(isFolkOnlyAlter(komaToAlter(4))).toBe(false);
    expect(isFolkOnlyAlter(komaToAlter(2))).toBe(true);
    expect(isFolkOnlyAlter(komaToAlter(-3))).toBe(true);
    const back = importMusicXml(exportMusicXml(scoreOf([1, 4, 5, 8], false)));
    expect(back.score.meta.signSet).toBeUndefined();
    expect(back.issues.map((i) => i.code)).not.toContain('sign-set-detected');
  });

  it('FX5: the 53-division value of 2 komas (0.453) is read as 2 komas in a folk file, and moves to a semitone in an art music reading', () => {
    expect(readXmlAlter(0.453, true, true).alter).toBeCloseTo(komaToAlter(2), 9);
    expect(readXmlAlter(0.453, true, true).interpreted).toBe(true);
    expect(readXmlAlter(0.453, true, false).rounded).toBe(true);
    expect(isFolkOnlyAlter(0.453)).toBe(true);
  });

  it('FX6: a folk key signature (B flat with 2 komas) comes back with the sign set', () => {
    let score = scoreOf([-2, -2], true);
    score = structuredClone(setKeyAlters(score.measures[0].id, { B: komaToAlter(-2) }, 'score').apply(score));
    const back = importMusicXml(exportMusicXml(score));
    expect(back.score.meta.signSet).toBe('folk');
    expect(back.score.measures[0].keyAlters?.B).toBeCloseTo(komaToAlter(-2), 9);
  });
});
