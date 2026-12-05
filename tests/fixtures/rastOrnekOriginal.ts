// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Acceptance fixture of M15-6 (Turkish koma): "Rast Örneği", a four-measure phrase in 4/4 in the makam Rast on G, with the
 * Rast key signature (B koma flat, F sharp) and no accidental written on any note, because the key signature carries both.
 *
 * Source: original work written for MiLaSi, see docs/CORPUS_POLICY.md.
 * Composer: MiLaSi project (original)
 * License: CC0 1.0
 */
import { setScoreMetadata } from '../../src/core/commands';
import { createEmptyScore, createNote, createPitch } from '../../src/core/factory';
import type { NoteEvent, PitchStep, Score } from '../../src/core/model';
import { setKeyAlters } from '../../src/core/structureCommands';
import { MAKAM_KEYS } from '../../src/turkish/makamKeys';

type Base = 'quarter' | 'eighth' | 'half';
/** [step, octave, duration]; the alteration comes from the Rast key signature. */
const PHRASE: ReadonlyArray<ReadonlyArray<readonly [PitchStep, number, Base]>> = [
  [['G', 4, 'quarter'], ['A', 4, 'quarter'], ['B', 4, 'quarter'], ['C', 5, 'quarter']],
  [['D', 5, 'quarter'], ['E', 5, 'quarter'], ['F', 5, 'eighth'], ['E', 5, 'eighth'], ['D', 5, 'quarter']],
  [['G', 5, 'half'], ['F', 5, 'quarter'], ['E', 5, 'quarter']],
  [['C', 5, 'quarter'], ['B', 4, 'quarter'], ['A', 4, 'quarter'], ['G', 4, 'quarter']],
];

/** The pitches the phrase should have, in order, as "step+octave". */
export const RAST_PHRASE_NAMES: readonly string[] = PHRASE.flat().map(([s, o]) => `${s}${o}`);

/** Builds the score: one treble staff, four measures, the Rast key signature on all of them. */
export function buildRastPhrase(): Score {
  let score = createEmptyScore({ measures: 4 });
  score = setKeyAlters(score.measures[0].id, MAKAM_KEYS[0].keyAlters, 'score').apply(score);
  score = structuredClone(score);
  const staff = score.parts[0].staves[0];
  const rast = MAKAM_KEYS[0].keyAlters;
  score.measures.forEach((m, i) => {
    staff.measures[m.id].voices[0].events = PHRASE[i].map(([step, octave, baseType]) =>
      createNote({ pitches: [createPitch(step, octave, rast[step] ?? 0)], baseType })
    );
  });
  return setScoreMetadata({ title: 'Rast Örneği', composer: 'MiLaSi project' }).apply(score);
}

/** The notes of the first staff in order. */
export function rastNotes(score: Score): NoteEvent[] {
  return score.measures.flatMap((m) => score.parts[0].staves[0].measures[m.id].voices[0].events as NoteEvent[]);
}
