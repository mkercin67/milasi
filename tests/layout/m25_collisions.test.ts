// SPDX-License-Identifier: GPL-3.0-or-later
// M25: hairpins and dynamic signs share the line under the staff without overprinting. See docs/design/m25-collisions.md.
import { describe, expect, it } from 'vitest';
import { createEmptyScore, createNote, createPitch } from '../../src/core/factory';
import type { BaseDurationType, Score } from '../../src/core/model';
import { setDynamic, toggleHairpin } from '../../src/core/notationCommands';
import { layoutScore } from '../../src/layout/layoutScore';
import { layoutDynamics, layoutHairpins } from '../../src/layout/notations';

/** Four notes in one measure of the given length; returns the score and the event ids. */
function make(baseType: BaseDurationType = 'quarter'): { score: Score; ids: string[] } {
  const score = structuredClone(createEmptyScore({ measures: 1 }));
  const staff = score.parts[0].staves[0];
  const evs = (['C', 'D', 'E', 'F'] as const).map((s) => createNote({ pitches: [createPitch(s, 4, 0)], baseType }));
  staff.measures[score.measures[0].id].voices[0].events = evs;
  return { score, ids: evs.map((e) => e.id) };
}
const staffOf = (s: Score) => s.parts[0].staves[0].id;
function hairpinFrom(score: Score, ids: string[], from: number, to: number, type: 'crescendo' | 'diminuendo' = 'crescendo'): Score {
  return toggleHairpin({ kind: 'range', staffId: staffOf(score), voiceIndex: 1, anchorId: ids[from], focusId: ids[to] }, type).apply(score);
}
const dyn = (score: Score, id: string, sign: string): Score => setDynamic(id, sign).apply(score);
const nums = (d: string): number[] => d.match(/-?\d+(\.\d+)?/g)!.map(Number);
const xsOf = (d: string): number[] => nums(d).filter((_, i) => i % 2 === 0);
const ysOf = (d: string): number[] => nums(d).filter((_, i) => i % 2 === 1);

describe('M25: dynamics and hairpins', () => {
  it('CA1: a hairpin between two dynamic signs starts after the first and ends before the second', () => {
    const { score, ids } = make();
    const s = dyn(dyn(hairpinFrom(score, ids, 0, 2), ids[0], 'p'), ids[2], 'f');
    const layout = layoutScore(s, { width: 70 });
    const [p, f] = [ids[0], ids[2]].map((id) => layoutDynamics(s, layout).find((d) => d.eventId === id)!);
    const [h] = layoutHairpins(s, layout);
    const xs = xsOf(h.d);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(p.x + 1.35);
    expect(Math.max(...xs)).toBeLessThanOrEqual(f.x);
  });

  it('CA2: a hairpin without signs at its ends keeps its usual place and length', () => {
    const { score, ids } = make();
    const s = hairpinFrom(score, ids, 0, 2);
    const layout = layoutScore(s, { width: 70 });
    const [h] = layoutHairpins(s, layout);
    const xs = xsOf(h.d);
    const index = layout.systems[0].items.filter((i) => i.eventId === ids[0] && i.glyph?.startsWith('notehead'));
    expect(Math.min(...xs)).toBeCloseTo(index[0].x, 1);
    expect(Math.min(...ysOf(h.d))).toBeGreaterThan(4); // below the staff, as before M25
  });

  it('CA3: a hairpin that passes a dynamic sign runs below it', () => {
    const { score, ids } = make();
    const plain = hairpinFrom(score, ids, 0, 3);
    const s = dyn(plain, ids[1], 'mf');
    const layout = layoutScore(s, { width: 70 });
    const sign = layoutDynamics(s, layout).find((d) => d.eventId === ids[1])!;
    const [h] = layoutHairpins(s, layout);
    expect(Math.min(...ysOf(h.d))).toBeGreaterThan(sign.y);
    const [h0] = layoutHairpins(plain, layoutScore(plain, { width: 70 }));
    expect(Math.min(...ysOf(h0.d))).toBeLessThan(Math.min(...ysOf(h.d)));
  });

  it('CA4: two wide signs on close notes do not overprint', () => {
    const { score, ids } = make('16th');
    const s = dyn(dyn(score, ids[0], 'mf'), ids[1], 'sfz');
    const signs = layoutDynamics(s, layoutScore(s, { width: 70 }));
    const a = signs.find((d) => d.eventId === ids[0])!;
    const b = signs.find((d) => d.eventId === ids[1])!;
    expect(b.x).toBeGreaterThanOrEqual(a.x + 3.1);
  });

  it('CA5: a sign the user moved by hand is not pushed', () => {
    const { score, ids } = make('16th');
    const s = structuredClone(dyn(dyn(score, ids[0], 'mf'), ids[1], 'sfz'));
    s.overrides[`${ids[1]}-dynamic`] = { dx: -1.5 };
    const signs = layoutDynamics(s, layoutScore(s, { width: 70 }));
    const a = signs.find((d) => d.eventId === ids[0])!;
    const b = signs.find((d) => d.eventId === ids[1])!;
    expect(b.x).toBeLessThan(a.x + 3.1);
  });

  it('CA6: signs far apart keep their usual place (the pass changes nothing without a collision)', () => {
    const { score, ids } = make();
    const s = dyn(dyn(score, ids[0], 'p'), ids[3], 'f');
    const layout = layoutScore(s, { width: 70 });
    const signs = layoutDynamics(s, layout);
    const note = layout.systems[0].items.find((i) => i.eventId === ids[0] && i.glyph?.startsWith('notehead'))!;
    expect(signs.find((d) => d.eventId === ids[0])!.x).toBeCloseTo(note.x + 0.5 * 1.18 - 0.75, 0);
  });
});
