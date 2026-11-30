// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Acceptance fixture of M10 (text marks, rehearsal marks, bowing): "Short Phrase for Violin with Marks", four measures
 * in 4/4, C major: dolce, poco a poco cresc., pizz. and arco, down-bows and up-bows, rehearsal marks A and B.
 *
 * Source: original work written for MiLaSi, see docs/CORPUS_POLICY.md.
 * Composer: MiLaSi project (original)
 * License: CC0 1.0
 *
 * Token grammar: see mozartK545Mm1to7.ts.
 */
import { setRehearsal, setScoreMetadata } from '../../src/core/commands';
import { addPart, removePart } from '../../src/core/ensembleCommands';
import { createEmptyScore } from '../../src/core/factory';
import type { Score } from '../../src/core/model';
import { setTextMarks, toggleBowing } from '../../src/core/notationCommands';
import { parseMarkedMeasure } from './markedMeasures';

export const MARKS_VIOLIN: readonly string[] = ['C5/4 D5/4 E5/4 F5/4', 'G5/2 E5/2', 'F5/4 D5/4 G4/4 B4/4', 'C5/1'];

/** Builds the score: one violin part. */
export function buildTextMarksPhrase(): Score {
  let score = createEmptyScore({ measures: 4 });
  score = addPart('violin').apply(score);
  score = removePart(score.parts[0].id).apply(score);
  score = structuredClone(score);
  const staff = score.parts[0].staves[0];
  score.measures.forEach((m, i) => {
    staff.measures[m.id].voices[0].events = parseMarkedMeasure(MARKS_VIOLIN[i]).events;
  });
  const ev = (m: number, i: number): string => staff.measures[score.measures[m].id].voices[0].events[i].id;
  score = setTextMarks(ev(0, 0), [{ text: 'dolce', style: 'expression', placement: 'above' }]).apply(score);
  score = setTextMarks(ev(1, 0), [{ text: 'poco a poco cresc.', style: 'expression', placement: 'below' }]).apply(score);
  score = setTextMarks(ev(2, 0), [{ text: 'pizz.', style: 'technique', placement: 'above' }]).apply(score);
  score = setTextMarks(ev(3, 0), [{ text: 'arco', style: 'technique', placement: 'above' }]).apply(score);
  (['down', 'up', 'down'] as const).forEach((b, k) => {
    score = toggleBowing(ev(0, k + 1), b).apply(score);
  });
  score = setRehearsal(score.measures[0].id, 'A').apply(score);
  score = setRehearsal(score.measures[2].id, 'B').apply(score);
  return setScoreMetadata({ title: 'Short Phrase for Violin with Marks', composer: 'MiLaSi project' }).apply(score);
}
