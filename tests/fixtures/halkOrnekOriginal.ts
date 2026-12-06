// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Acceptance fixture of M15-7 (Turkish folk music signs): "Halk Örneği", a four-measure phrase in 4/4 with the folk
 * sign set, the folk key signature (B flat with 2 komas) and one note with a 3-koma sharp (F, written with the digit 3).
 *
 * Source: original work written for MiLaSi, see docs/CORPUS_POLICY.md. It is not taken from any published score.
 * Composer: MiLaSi project (original)
 * License: CC0 1.0
 */
import { setScoreMetadata } from '../../src/core/commands';
import { createEmptyScore, createNote, createPitch } from '../../src/core/factory';
import type { NoteEvent, PitchStep, Score } from '../../src/core/model';
import { setKeyAlters, setScoreSignSet } from '../../src/core/structureCommands';
import { komaToAlter } from '../../src/turkish/koma';

type Base = 'quarter' | 'eighth';
/** [step, octave, duration, komas of the note beyond the key signature]; the B notes take the key signature. */
const PHRASE: ReadonlyArray<ReadonlyArray<readonly [PitchStep, number, Base, number?]>> = [
  [['G', 4, 'quarter'], ['A', 4, 'quarter'], ['B', 4, 'quarter'], ['A', 4, 'quarter']],
  [['G', 4, 'quarter'], ['B', 4, 'quarter'], ['C', 5, 'quarter'], ['D', 5, 'quarter']],
  [['D', 5, 'quarter'], ['E', 5, 'eighth'], ['F', 5, 'eighth', 3], ['E', 5, 'quarter'], ['D', 5, 'quarter']],
  [['C', 5, 'quarter'], ['B', 4, 'quarter'], ['A', 4, 'quarter'], ['G', 4, 'quarter']],
];

/** The folk key signature: B flat with 2 komas. */
export const FOLK_KEY = { B: komaToAlter(-2) } as const;

/** The pitches the phrase should have, in order, as "step+octave". */
export const FOLK_PHRASE_NAMES: readonly string[] = PHRASE.flat().map(([s, o]) => `${s}${o}`);

/** Builds the score: one treble staff, four measures, folk sign set, the folk key signature on all of them. */
export function buildFolkPhrase(): Score {
  let score = createEmptyScore({ measures: 4 });
  score = setScoreSignSet('folk').apply(score);
  score = setKeyAlters(score.measures[0].id, FOLK_KEY, 'score').apply(score);
  score = structuredClone(score);
  const staff = score.parts[0].staves[0];
  score.measures.forEach((m, i) => {
    staff.measures[m.id].voices[0].events = PHRASE[i].map(([step, octave, baseType, komas]) =>
      createNote({ pitches: [createPitch(step, octave, komas !== undefined ? komaToAlter(komas) : (FOLK_KEY as Record<string, number>)[step] ?? 0)], baseType })
    );
  });
  return setScoreMetadata({ title: 'Halk Örneği', composer: 'MiLaSi project' }).apply(score);
}

/** The notes of the first staff in order. */
export function folkNotes(score: Score): NoteEvent[] {
  return score.measures.flatMap((m) => score.parts[0].staves[0].measures[m.id].voices[0].events as NoteEvent[]);
}
