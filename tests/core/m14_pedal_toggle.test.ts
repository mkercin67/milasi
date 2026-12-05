// SPDX-License-Identifier: GPL-3.0-or-later
// M14-3: the pedal toggle of the interface: which staff gets the pedal, and which events.
import { describe, expect, it } from 'vitest';
import { createEmptyScore, createNote, createPitch, createRest } from '../../src/core/factory';
import type { Score } from '../../src/core/model';
import { setPedalStyleInSelection, togglePedal } from '../../src/core/notationCommands';
import type { Selection } from '../../src/core/selection';
import { validateScore } from '../../src/core/validate';
import { resolveNotationTarget } from '../../src/ui/editor/notationTarget';
import { buildClarinetPianoPhrase } from '../fixtures/clarinetPianoOriginal';

const eventsOf = (s: Score, staffIdx: number, partIdx = 0) => s.measures.flatMap((m) => s.parts[partIdx].staves[staffIdx].measures[m.id].voices[0].events);

function single(): Score {
  const score = createEmptyScore({ numMeasures: 2 });
  const notes = (['C', 'E', 'G', 'C'] as const).map((s) => createNote({ pitches: [createPitch(s, 4, 0)], baseType: 'quarter' }));
  score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = notes;
  score.parts[0].staves[0].measures[score.measures[1].id].voices[0].events = [0, 1, 2, 3].map(() => createRest({ baseType: 'quarter' }));
  return score;
}
const range = (score: Score, partIdx: number, staffIdx: number, from: number, to: number): Selection => {
  const ev = eventsOf(score, staffIdx, partIdx);
  return { kind: 'range', staffId: score.parts[partIdx].staves[staffIdx].id, voiceIndex: 1, anchorId: ev[from].id, focusId: ev[to].id };
};

describe('M14-3: pedal toggle', () => {
  it('TP1: a range gets a pedal from its first to its last event, and the same range again takes it away', () => {
    const score = single();
    const ev = eventsOf(score, 0);
    const sel = range(score, 0, 0, 0, 2);
    const a = togglePedal(sel).apply(score);
    expect(a.parts[0].staves[0].pedals).toHaveLength(1);
    expect(a.parts[0].staves[0].pedals![0]).toMatchObject({ startEventId: ev[0].id, endEventId: ev[2].id });
    expect(validateScore(a).filter((p) => p.severity === 'error')).toEqual([]);
    expect(togglePedal(sel).apply(a).parts[0].staves[0].pedals ?? []).toHaveLength(0);
  });

  it('TP2: one selected event gets a pedal over that event alone, and the style is kept', () => {
    const score = single();
    const ev = eventsOf(score, 0);
    const a = togglePedal({ kind: 'event', id: ev[1].id }, 'line').apply(score);
    expect(a.parts[0].staves[0].pedals![0]).toMatchObject({ startEventId: ev[1].id, endEventId: ev[1].id, style: 'line' });
  });

  it('TP3: a range in the upper staff of a piano puts the pedal on the lower staff, over the events that start in the same time span', () => {
    const score = buildClarinetPianoPhrase();
    const upper = eventsOf(score, 0, 1);
    const lower = eventsOf(score, 1, 1);
    const a = togglePedal(range(score, 1, 0, 0, 1)).apply(score);
    expect(a.parts[1].staves[0].pedals).toBeUndefined();
    const pedals = a.parts[1].staves[1].pedals!;
    expect(pedals).toHaveLength(1);
    expect(pedals[0].startEventId).toBe(lower[0].id);
    expect(lower.some((e) => e.id === pedals[0].endEventId)).toBe(true);
    expect(upper.length).toBeGreaterThan(1);
    expect(validateScore(a).filter((p) => p.severity === 'error')).toEqual([]);
    expect(togglePedal(range(score, 1, 0, 0, 1)).apply(a).parts[1].staves[1].pedals ?? []).toHaveLength(0);
  });

  it('TP4: a range in the lower staff of a piano gets the pedal on that staff, and a single-staff part in an ensemble keeps its own staff', () => {
    const score = buildClarinetPianoPhrase();
    const a = togglePedal(range(score, 1, 1, 0, 2)).apply(score);
    expect(a.parts[1].staves[1].pedals).toHaveLength(1);
    const clarinet = eventsOf(score, 0, 0);
    const b = togglePedal({ kind: 'event', id: clarinet[0].id }).apply(score);
    expect(b.parts[0].staves[0].pedals).toHaveLength(1);
  });

  it('TP5: no selection, or an unknown event, leaves the score as it is', () => {
    const score = single();
    expect(togglePedal({ kind: 'none' }).apply(score)).toBe(score);
    expect(togglePedal({ kind: 'event', id: 'missing' }).apply(score)).toBe(score);
  });
  it('TP6: with no selection but a selected event, the target is that event and the pedal is added (the button and the command agree)', () => {
    const score = single();
    const ev = eventsOf(score, 0);
    const target = resolveNotationTarget(score, { kind: 'none' }, ev[1].id, 'select', null);
    expect(target).toEqual({ kind: 'event', id: ev[1].id });
    const a = togglePedal(target as Selection, 'line').apply(score);
    expect(a.parts[0].staves[0].pedals).toHaveLength(1);
    expect(a.parts[0].staves[0].pedals![0]).toMatchObject({ startEventId: ev[1].id, endEventId: ev[1].id, style: 'line' });
  });
  it('TP7: the style change turns the pedals under the selection to the new style in one step, and leaves the others alone', () => {
    const score = single();
    const ev = eventsOf(score, 0);
    let a = togglePedal(range(score, 0, 0, 0, 1), 'text').apply(score);
    a = togglePedal(range(a, 0, 0, 3, 4), 'text').apply(a);
    const b = setPedalStyleInSelection(range(a, 0, 0, 0, 1), 'line').apply(a);
    const styles = b.parts[0].staves[0].pedals!.map((p) => [p.startEventId, p.style ?? 'text']);
    expect(styles).toEqual([[ev[0].id, 'line'], [ev[3].id, 'text']]);
    expect(validateScore(b).filter((p) => p.severity === 'error')).toEqual([]);
    const back = setPedalStyleInSelection(range(b, 0, 0, 0, 1), 'text').apply(b);
    expect(back.parts[0].staves[0].pedals![0].style).toBeUndefined();
  });

  it('TP8: with no pedal under the selection, or the style already the same, the score is left as it is', () => {
    const score = single();
    const sel = range(score, 0, 0, 0, 1);
    expect(setPedalStyleInSelection(sel, 'line').apply(score)).toBe(score);
    const a = togglePedal(sel, 'line').apply(score);
    expect(setPedalStyleInSelection(sel, 'line').apply(a)).toBe(a);
    expect(setPedalStyleInSelection({ kind: 'none' }, 'line').apply(a)).toBe(a);
  });
});
