// SPDX-License-Identifier: GPL-3.0-or-later
// M27: one part of an ensemble score as a score of its own. See docs/design/m27-part-extraction.md.
import { describe, expect, it } from 'vitest';
import { addPart, setGroup } from '../../src/core/ensembleCommands';
import { createEmptyScore, createNote, createPitch } from '../../src/core/factory';
import type { Score } from '../../src/core/model';
import { extractPart, partFileName } from '../../src/core/partExtraction';
import { validateScore } from '../../src/core/validate';
import { deserializeScore, serializeScore } from '../../src/io/json';
import { layoutScore } from '../../src/layout/layoutScore';

/** A violin and a cello, each with four notes in the first measure; a bracket, a tempo and a manual move of the cello's first note. */
function trio(): { score: Score; violin: string; cello: string; celloFirst: string } {
  let score = structuredClone(createEmptyScore({ measures: 2 }));
  score = addPart('cello').apply(score);
  score = structuredClone(score);
  const m0 = score.measures[0].id;
  score.measures[0].tempo = { bpm: 96, beatUnit: 1, tempoText: 'Andante' };
  score.parts.forEach((p, i) => {
    p.staves[0].measures[m0].voices[0].events = [0, 1, 2, 3].map(() =>
      createNote({ pitches: [createPitch(i === 0 ? 'E' : 'C', i === 0 ? 5 : 3, 0)], baseType: 'quarter' })
    );
  });
  const celloFirst = score.parts[1].staves[0].measures[m0].voices[0].events[0].id;
  score.overrides[`${celloFirst}-dynamic`] = { dx: 1 };
  score.overrides[score.parts[0].staves[0].measures[m0].voices[0].events[0].id] = { dy: -1 };
  score = setGroup(score.parts.map((p) => p.id), 'bracket', 'through').apply(score);
  return { score, violin: score.parts[0].id, cello: score.parts[1].id, celloFirst };
}

describe('M27: part extraction', () => {
  it('PE1: the result holds only the chosen part, with its notes, and all measures and tempo', () => {
    const { score, cello } = trio();
    const out = extractPart(score, cello)!;
    expect(out.parts.map((p) => p.id)).toEqual([cello]);
    expect(out.measures).toHaveLength(2);
    expect(out.measures[0].tempo?.tempoText).toBe('Andante');
    expect(out.parts[0].staves[0].measures[out.measures[0].id].voices[0].events).toHaveLength(4);
    expect(out.id).not.toBe(score.id);
  });

  it('PE2: groups of the whole score are gone and the title names the part', () => {
    const { score, violin } = trio();
    expect(score.groups.length).toBeGreaterThan(0);
    const out = extractPart(score, violin)!;
    expect(out.groups).toEqual([]);
    expect(out.meta.title.endsWith(`– ${score.parts[0].name}`)).toBe(true);
  });

  it('PE3: only the manual layout overrides of the part stay', () => {
    const { score, cello, celloFirst } = trio();
    const out = extractPart(score, cello)!;
    expect(Object.keys(out.overrides)).toEqual([`${celloFirst}-dynamic`]);
  });

  it('PE4: the source score is not changed', () => {
    const { score, cello } = trio();
    const before = JSON.stringify(score);
    extractPart(score, cello);
    expect(JSON.stringify(score)).toBe(before);
  });

  it('PE5: an unknown part gives null', () => {
    const { score } = trio();
    expect(extractPart(score, 'nope')).toBeNull();
  });

  it('PE6: the extracted score is valid, survives JSON and can be laid out', () => {
    const { score, cello } = trio();
    const out = extractPart(score, cello)!;
    expect(validateScore(out).filter((p) => p.severity === 'error')).toEqual([]);
    const back = deserializeScore(serializeScore(out));
    expect(back.parts).toHaveLength(1);
    expect(layoutScore(back, { width: 90 }).systems.length).toBeGreaterThan(0);
  });

  it('PE7: the file name has the title and the part, without odd characters', () => {
    expect(partFileName({ meta: { title: 'Hicaz Saz / Semai', composer: '' } } as Score, { name: 'Violin I' })).toBe('Hicaz_Saz_Semai-Violin_I.sfscore');
    expect(partFileName({ meta: { title: '', composer: '' } } as Score, { name: '' })).toBe('part.sfscore');
  });
});
