// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Reference Score Fixture: R. Hoffstetter, "Serenade" from String Quartet in F major, Op. 3 No. 5, Hob. III:17
 * (formerly attributed to J. Haydn), flute arrangement of the melody, the pick-up measure and measures 1-8.
 * C major in the arrangement (no key signature), 4/4, Andante cantabile.
 *
 * Source: the melody as printed in a flute arrangement (single staff, treble clef); the notes were read by the
 *         project lead and entered by hand. The arrangement PDF is a visual reference only and stays in
 *         tests/private/, see docs/CORPUS_POLICY.md. Not in the fixture: the editor's tempo text and the
 *         "dolce" text (text expressions arrive in M10).
 * Composer: Roman Hoffstetter
 * Composer Death Year: 1815
 * License: Public Domain
 *
 * Token grammar: see markedMeasures.ts. The first measure is a pick-up (dotted eighth and sixteenth, 960
 * ticks). Slurs, one dynamics hairpin (diminuendo in m. 6). To be checked by the project owner (UNVERIFIED).
 */
import { setPickup, setScoreMetadata } from '../../src/core/commands';
import { createEmptyScore } from '../../src/core/factory';
import { addPart, removePart } from '../../src/core/ensembleCommands';
import type { Score } from '../../src/core/model';
import { applyMarks, fillStaffEvents } from './markedMeasures';

/** Pick-up: dotted eighth + sixteenth = 720 + 240 ticks. */
export const SERENADE_PICKUP_TICKS = 960;

export const SERENADE_FLUTE: readonly string[] = [
  '(E5/8. F5/16)',
  '(G5/8 E5/8) C5/2 (G5/8 E5/8)',
  '(A5/8 F5/8) C5/2 (F5/8 A5/8)',
  '(A5/8 G5/8) F5/8 E5/8 (E5/8 D5/8) C5/8 B4/8',
  '(B4/8 C5/8) G4/2 G5/8. G5/16',
  '(G5/8 A5/16 G5/16) F5/8 E5/8 (E5/8 D5/8 C5/8 B4/8)',
  '(>B4/4 C5/4)] r/4 (E5/8. F5/16)',
  '(G5/8 E5/8) C5/2 (G5/8 E5/8)',
  '(A5/8 F5/8) C5/2 (F5/8 A5/8)',
];

/** Builds the single-flute score: pick-up measure plus eight full measures. */
export function buildHoffstetterSerenadeMm0to8(): Score {
  let score = createEmptyScore({ measures: SERENADE_FLUTE.length });
  score = addPart('flute').apply(score);
  score = removePart(score.parts[0].id).apply(score);
  score = structuredClone(score);
  const pm = fillStaffEvents(score, 0, SERENADE_FLUTE);
  score = setPickup(score.measures[0].id, SERENADE_PICKUP_TICKS).apply(score);
  score = applyMarks(score, pm);
  return setScoreMetadata({ title: 'Serenade (pick-up and mm. 1-8)', composer: 'R. Hoffstetter' }).apply(score);
}
