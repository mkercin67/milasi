// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Acceptance fixture of M12 (chord symbols and fingering): "Short Lead Sheet Phrase for Piano", four measures in 4/4,
 * piano with the melody in the right hand and chords in the left hand. The chord symbols D#m, G#m, Cmaj7 and G7/B stand
 * over the first note of each measure; every melody note carries a finger, and the chords of the left hand carry the
 * fingers of their tones.
 *
 * Source: original work written for MiLaSi, see docs/CORPUS_POLICY.md.
 * Composer: MiLaSi project (original)
 * License: CC0 1.0
 *
 * Token grammar: see mozartK545Mm1to7.ts.
 */
import { setScoreMetadata } from '../../src/core/commands';
import { addPart, removePart } from '../../src/core/ensembleCommands';
import { createEmptyScore } from '../../src/core/factory';
import type { Finger, Score } from '../../src/core/model';
import { setChordSymbol, setFingerings } from '../../src/core/notationCommands';
import { parseMarkedMeasure } from './markedMeasures';

export const LEAD_RIGHT_HAND: readonly string[] = ['D#5/4 F#5/4 A#5/4 F#5/4', 'G#5/2 D#5/4 B4/4', 'E5/4 G5/4 B5/4 G5/4', 'D5/2 B4/2'];
export const LEAD_LEFT_HAND: readonly string[] = ['D#3+A#3/1', 'G#2+D#3/1', 'C3+G3/1', 'B2+F3/1'];
/** Chord symbols as typed, one per measure, on the first event of the right hand. */
export const LEAD_SYMBOLS: readonly string[] = ['D#m', 'G#m', 'Cmaj7', 'G7/B'];
/** Fingers of the right hand, one per note. */
export const LEAD_RIGHT_FINGERS: ReadonlyArray<readonly Finger[]> = [[2, 3, 5, 3], [5, 2, 1], [1, 2, 4, 2], [3, 1]];
/** Fingers of the left hand chords, lowest tone first. */
export const LEAD_LEFT_FINGERS: ReadonlyArray<readonly Finger[]> = [[5, 1], [5, 1], [5, 1], [5, 1]];

/** Builds the score: one piano part with two staves. */
export function buildLeadSheetPhrase(): Score {
  let score = createEmptyScore({ measures: 4 });
  score = addPart('piano').apply(score);
  score = removePart(score.parts[0].id).apply(score);
  score = structuredClone(score);
  const [right, left] = score.parts[0].staves;
  score.measures.forEach((m, i) => {
    right.measures[m.id].voices[0].events = parseMarkedMeasure(LEAD_RIGHT_HAND[i]).events;
    left.measures[m.id].voices[0].events = parseMarkedMeasure(LEAD_LEFT_HAND[i]).events;
  });
  score.measures.forEach((m, i) => {
    const rh = right.measures[m.id].voices[0].events;
    const lh = left.measures[m.id].voices[0].events;
    score = setChordSymbol(rh[0].id, LEAD_SYMBOLS[i]).apply(score);
    rh.forEach((e, k) => {
      score = setFingerings(e.id, [LEAD_RIGHT_FINGERS[i][k]]).apply(score);
    });
    score = setFingerings(lh[0].id, [...LEAD_LEFT_FINGERS[i]]).apply(score);
  });
  return setScoreMetadata({ title: 'Short Lead Sheet Phrase for Piano', composer: 'MiLaSi project' }).apply(score);
}
