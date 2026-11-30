// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Acceptance fixture of M9b (transposing instruments): "Short Phrase for B-flat Clarinet and Piano", four measures
 * in 4/4, concert B-flat major.
 *
 * Source: original work written for MiLaSi, see docs/CORPUS_POLICY.md.
 * Composer: MiLaSi project (original)
 * License: CC0 1.0
 *
 * The clarinet is written a major second above the sounding pitch (written key C major, no key signature), the
 * piano is in concert pitch (two flats). Token grammar: see mozartK545Mm1to7.ts.
 */
import { setKeySignature, setScoreMetadata } from '../../src/core/commands';
import { addPart, removePart } from '../../src/core/ensembleCommands';
import { createEmptyScore } from '../../src/core/factory';
import type { Score } from '../../src/core/model';
import { parseMarkedMeasure } from './markedMeasures';

/** Clarinet, WRITTEN pitch. */
export const PHRASE_CLARINET: readonly string[] = [
  'C5/4 D5/4 E5/4 F5/4',
  'G5/2 E5/2',
  'F5/4 D5/4 G4/4 B4/4',
  'C5/1',
];
/** Piano right hand, concert pitch. */
export const PHRASE_PIANO_RH: readonly string[] = [
  'D4+F4/1',
  'C4+F4+A4/1',
  'Bb3+D4+F4/2 C4+F4+A4/2',
  'Bb3+D4+F4/1',
];
/** Piano left hand, concert pitch. */
export const PHRASE_PIANO_LH: readonly string[] = ['Bb2/2 F2/2', 'F2/2 C3/2', 'Bb2/2 F2/2', 'Bb2/1'];

/** Sounding MIDI keys of the clarinet part: the written notes a major second lower. */
export const PHRASE_CLARINET_SOUNDING_KEYS: readonly number[] = [70, 72, 74, 75, 77, 74, 75, 72, 65, 69, 70];

/** Builds the score: clarinet in B-flat above the piano; the measures carry the concert key (two flats). */
export function buildClarinetPianoPhrase(): Score {
  let score = createEmptyScore({ measures: 4 });
  score = addPart('clarinetBb').apply(score);
  score = addPart('piano').apply(score);
  score = removePart(score.parts[0].id).apply(score);
  score = structuredClone(score);
  const fill = (partIndex: number, staffIndex: number, lines: readonly string[]): void => {
    const staff = score.parts[partIndex].staves[staffIndex];
    score.measures.forEach((m, i) => {
      staff.measures[m.id].voices[0].events = parseMarkedMeasure(lines[i]).events;
    });
  };
  fill(0, 0, PHRASE_CLARINET);
  fill(1, 0, PHRASE_PIANO_RH);
  fill(1, 1, PHRASE_PIANO_LH);
  for (const m of score.measures) score = setKeySignature(m.id, -2).apply(score);
  return setScoreMetadata({ title: 'Short Phrase for B-flat Clarinet and Piano', composer: 'MiLaSi project' }).apply(score);
}
