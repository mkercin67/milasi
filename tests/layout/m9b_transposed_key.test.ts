// SPDX-License-Identifier: GPL-3.0-or-later
// M9b-2: a transposing staff is laid out against its written key signature.
import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { setKeySignature } from '../../src/core/commands';
import { addPart } from '../../src/core/ensembleCommands';
import { createEmptyScore, createNote, createPitch } from '../../src/core/factory';
import type { Score } from '../../src/core/model';
import { layoutScore } from '../../src/layout/layoutScore';
import type { LayoutItem } from '../../src/layout/types';

const BB = { diatonic: -1, chromatic: -2 };

/** Flute (concert) over a B-flat clarinet over a B-flat clarinet, in the given concert key. */
function build(concertKey: number): Score {
  let score = createEmptyScore({ numMeasures: 2 });
  score = addPart('clarinetBb').apply(score);
  score = addPart('flute').apply(score);
  for (const m of score.measures) score = setKeySignature(m.id, concertKey).apply(score);
  return score;
}

const keyItems = (score: Score, staffIndex: number): LayoutItem[] => {
  const sys = layoutScore(score).systems[0];
  const id = sys.staves[staffIndex].id;
  return sys.items.filter((it) => it.id.includes('keysig-') && it.staffId === id);
};

describe('M9b-2: written key signature per staff', () => {
  it('KL1: concert B-flat major shows two flats on a concert staff and none on a B-flat clarinet staff', () => {
    const score = build(-2);
    expect(score.parts[1].transposition).toEqual(BB);
    expect(keyItems(score, 0)).toHaveLength(2);
    expect(keyItems(score, 1)).toHaveLength(0);
    expect(keyItems(score, 2)).toHaveLength(2);
  });

  it('KL2: concert C major shows two sharps on the B-flat clarinet staff and nothing on the others', () => {
    const score = build(0);
    expect(keyItems(score, 0)).toHaveLength(0);
    expect(keyItems(score, 1)).toHaveLength(2);
    expect(keyItems(score, 2)).toHaveLength(0);
  });

  it('KL3: the concert key of the measure is untouched by the layout', () => {
    const score = build(-2);
    layoutScore(score);
    expect(score.measures.every((m) => m.keySig === -2)).toBe(true);
  });

  it('KL4: a key change in the middle is drawn for the staff in its written key', () => {
    let score = build(0);
    score = setKeySignature(score.measures[1].id, -2).apply(score);
    const sys = layoutScore(score).systems[0];
    const clarinetId = sys.staves[1].id;
    const changeItems = (staffId: string): LayoutItem[] => sys.items.filter((it) => it.id.includes('keychange-') && it.staffId === staffId);
    // concert C to B-flat major: the flute staff gets two flats; the clarinet staff goes from two sharps to none (naturals)
    expect(changeItems(sys.staves[0].id).length).toBe(2);
    expect(changeItems(clarinetId).length).toBe(2);
  });

  it('KL5: a written B-flat needs an accidental on the clarinet staff (written key C) but not on a concert staff in B-flat major', () => {
    const bflat = () => createNote({ pitches: [{ ...createPitch('B', 4, -1) }], baseType: 'whole' });
    const score = produce(build(-2), (draft) => {
      for (const part of draft.parts) part.staves[0].measures[draft.measures[0].id].voices[0].events = [bflat()];
    });
    const sys = layoutScore(score).systems[0];
    const flats = (k: number): number => sys.items.filter((it) => it.glyph === 'accidentalFlat' && it.staffId === sys.staves[k].id && !it.id.includes('keysig-')).length;
    expect(flats(0)).toBe(0);
    expect(flats(1)).toBe(1);
    expect(flats(2)).toBe(0);
  });
});
