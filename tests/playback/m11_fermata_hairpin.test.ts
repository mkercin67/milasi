// SPDX-License-Identifier: GPL-3.0-or-later
// M11-1: playback of fermatas (score-wide hold) and of crescendo / diminuendo hairpins.
import { describe, expect, it } from 'vitest';
import { createEmptyScore, createGrandStaffScore, createNote, createPitch, createRest } from '../../src/core/factory';
import type { HairpinType, NoteEvent, Score } from '../../src/core/model';
import { setDynamic } from '../../src/core/notationCommands';
import { buildSchedule } from '../../src/playback/schedule';
import { defaultHairpinTarget, hairpinVelocity } from '../../src/playback/hairpinVelocity';
import { makeTimeWarp } from '../../src/playback/timeWarp';

const quarter = (): NoteEvent => createNote({ pitches: [createPitch('C', 5, 0)], baseType: 'quarter' });

/** 120 bpm (a quarter lasts 0.5 s), 4/4. `bars` bars of four quarter notes on the first staff. */
function build(bars = 1): { score: Score; bars: NoteEvent[][] } {
  const score = createEmptyScore({ numMeasures: bars });
  const all: NoteEvent[][] = [];
  for (let b = 0; b < bars; b++) {
    const evs = [quarter(), quarter(), quarter(), quarter()];
    score.parts[0].staves[0].measures[score.measures[b].id].voices[0].events = evs;
    all.push(evs);
  }
  return { score, bars: all };
}

const starts = (score: Score): number[] => buildSchedule(score).notes.map((n) => n.startSeconds);

describe('M11-1: fermata playback', () => {
  it('PB1: a fermata holds its note for twice its length and the following notes move later', () => {
    const { score, bars } = build();
    bars[0][1].fermata = 'above';
    const notes = buildSchedule(score).notes;
    expect(notes.map((n) => n.startSeconds)).toEqual([0, 0.5, 1.5, 2.0]);
    expect(notes[1].durationSeconds).toBeCloseTo(1.0, 9);
    expect(notes[0].durationSeconds).toBeCloseTo(0.5, 9);
    expect(buildSchedule(score).totalSeconds).toBeCloseTo(2.5, 9);
  });

  it('PB2: the parts stop together: a fermata in one staff moves the notes of the other staff too', () => {
    const score = createGrandStaffScore({ numMeasures: 1 });
    const upper = [quarter(), quarter(), quarter(), quarter()];
    const lower = [quarter(), quarter(), quarter(), quarter()];
    score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = upper;
    score.parts[0].staves[1].measures[score.measures[0].id].voices[0].events = lower;
    upper[1].fermata = 'above'; // treble, beat 2
    const sched = buildSchedule(score);
    const byId = (id: string) => sched.notes.find((n) => n.eventId === id)!;
    expect(byId(lower[2].id).startSeconds).toBeCloseTo(1.5, 9);
    expect(byId(lower[3].id).startSeconds).toBeCloseTo(2.0, 9);
    // the bass note that was sounding at the fermata is held with it
    expect(byId(lower[1].id).durationSeconds).toBeCloseTo(1.0, 9);
  });

  it('PB3: two fermatas add up, a fermata on a rest holds the rest, and the bar starts follow the warped clock', () => {
    const { score, bars } = build(2);
    const rest = createRest({ baseType: 'quarter' });
    score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events[2] = rest;
    bars[0][1].fermata = 'above';
    rest.fermata = 'above';
    const sched = buildSchedule(score);
    // bar 1: quarter held 1.0 s, rest held 1.0 s: the bar takes 2 s + 1 s = 3.0 s
    expect(sched.measureStarts[1].startSeconds).toBeCloseTo(3.0, 9);
    expect(sched.eventTimes.get(bars[1][0].id)!.startSeconds).toBeCloseTo(3.0, 9);
    expect(sched.totalSeconds).toBeCloseTo(5.0, 9);
    expect(sched.eventTimes.get(bars[0][3].id)!.startSeconds).toBeCloseTo(2.5, 9);
  });

  it('PB4: a fermata inside a repeated bar is held on every pass', () => {
    const { score, bars } = build();
    score.measures[0].repeatEnd = true;
    bars[0][1].fermata = 'above';
    const sched = buildSchedule(score);
    expect(sched.totalSeconds).toBeCloseTo(5.0, 9);
    expect(sched.notes.map((n) => n.startSeconds)).toEqual([0, 0.5, 1.5, 2.0, 2.5, 3.0, 4.0, 4.5]);
  });

  it('PB5: starting from an event after a fermata keeps the offsets exact', () => {
    const { score, bars } = build();
    bars[0][1].fermata = 'above';
    const sched = buildSchedule(score, { fromEventId: bars[0][2].id });
    expect(sched.notes.map((n) => n.startSeconds)).toEqual([0, 0.5]);
  });

  it('PB6: makeTimeWarp merges points at the same moment and is the identity without points', () => {
    expect(makeTimeWarp([])(1.25)).toBe(1.25);
    const warp = makeTimeWarp([
      { at: 1, extra: 0.5 },
      { at: 1, extra: 0.75 },
      { at: 2, extra: 1 },
    ]);
    expect(warp(0.9)).toBeCloseTo(0.9, 9);
    expect(warp(1)).toBeCloseTo(1.75, 9);
    expect(warp(2)).toBeCloseTo(3.75, 9);
  });

  it('PB7: a score without fermata keeps its plain timing', () => {
    const { score } = build();
    expect(starts(score)).toEqual([0, 0.5, 1, 1.5]);
    expect(buildSchedule(score).totalSeconds).toBeCloseTo(2.0, 9);
  });
});

describe('M11-1: hairpin playback', () => {
  const hairpin = (score: Score, type: HairpinType, from: NoteEvent, to: NoteEvent): void => {
    const staff = score.parts[0].staves[0];
    staff.hairpins = [{ id: 'h1', type, startEventId: from.id, endEventId: to.id }];
  };
  const velocities = (score: Score): number[] => buildSchedule(score).notes.map((n) => n.velocity);

  it('PB8: a crescendo ramps to the dynamic written right after it', () => {
    const { score, bars } = build(2);
    let s = setDynamic(bars[0][0].id, 'p').apply(score);
    s = structuredClone(setDynamic(bars[1][0].id, 'f').apply(s));
    hairpin(s, 'crescendo', bars[0][0], bars[0][3]);
    const v = velocities(s);
    expect(v[0]).toBeCloseTo(0.4, 9);
    expect(v[1]).toBeCloseTo(0.4 + 0.45 / 3, 9);
    expect(v[2]).toBeCloseTo(0.4 + (0.45 * 2) / 3, 9);
    expect(v[3]).toBeCloseTo(0.85, 9);
    expect(v[4]).toBeCloseTo(0.85, 9);
  });

  it('PB9: without a later dynamic a crescendo goes two steps up and a diminuendo two steps down', () => {
    const { score, bars } = build();
    const s = structuredClone(setDynamic(bars[0][0].id, 'p').apply(score));
    hairpin(s, 'crescendo', bars[0][0], bars[0][3]);
    const up = velocities(s);
    expect(up[0]).toBeCloseTo(0.4, 9);
    expect(up[3]).toBeCloseTo(0.7, 9);

    const d = build();
    const s2 = structuredClone(setDynamic(d.bars[0][0].id, 'mf').apply(d.score));
    hairpin(s2, 'diminuendo', d.bars[0][0], d.bars[0][3]);
    const down = velocities(s2);
    expect(down[0]).toBeCloseTo(0.7, 9);
    expect(down[3]).toBeCloseTo(0.4, 9);
  });

  it('PB10: the target is clamped to the pp..ff scale and the velocity stays in 0..1', () => {
    expect(defaultHairpinTarget(0.25, 'diminuendo')).toBeCloseTo(0.25, 9);
    expect(defaultHairpinTarget(1.0, 'crescendo')).toBeCloseTo(1.0, 9);
    expect(defaultHairpinTarget(0.85, 'crescendo')).toBeCloseTo(1.0, 9);
    expect(hairpinVelocity(0.4, 0.9, -1)).toBeCloseTo(0.4, 9);
    expect(hairpinVelocity(0.4, 0.9, 2)).toBeCloseTo(0.9, 9);
  });

  it('PB11: notes after the hairpin keep its target level until the next written dynamic', () => {
    const { score, bars } = build(2);
    const s = structuredClone(setDynamic(bars[0][0].id, 'p').apply(score));
    hairpin(s, 'crescendo', bars[0][0], bars[0][1]);
    const v = velocities(s);
    expect(v[1]).toBeCloseTo(0.7, 9);
    expect(v[2]).toBeCloseTo(0.7, 9);
    expect(v[7]).toBeCloseTo(0.7, 9);
  });

  it('PB12: a score without hairpins keeps its dynamics unchanged', () => {
    const { score, bars } = build();
    const s = setDynamic(bars[0][1].id, 'f').apply(score);
    expect(velocities(s)).toEqual([0.7, 0.85, 0.85, 0.85]);
  });
});
