// SPDX-License-Identifier: GPL-3.0-or-later
// M11-4: practice tools of the player: speed, loop, count-in and metronome.
import { describe, expect, it } from 'vitest';
import { createEmptyScore, createNote, createPitch } from '../../src/core/factory';
import type { Score } from '../../src/core/model';
import { FakeEngine } from '../../src/playback/fakeEngine';
import { clickTimes, countInBar, quartersPerBeat } from '../../src/playback/metronome';
import { MAX_SPEED, MIN_SPEED, Player } from '../../src/playback/player';
import { buildSchedule } from '../../src/playback/schedule';

/** One 4/4 bar of four quarter notes at 120 bpm (a quarter lasts 0.5 s). */
function oneBar(): { score: Score; ids: string[] } {
  const score = createEmptyScore({ numMeasures: 1 });
  const evs = [0, 1, 2, 3].map(() => createNote({ pitches: [createPitch('C', 5, 0)], baseType: 'quarter' }));
  score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = evs;
  return { score, ids: evs.map((e) => e.id) };
}

/** Runs the player for `seconds` of engine time in steps of 0.1 s. */
async function run(player: Player, engine: FakeEngine, seconds: number, from?: string): Promise<void> {
  await player.play(from);
  const steps = Math.round(seconds / 0.1);
  for (let i = 0; i < steps; i++) {
    engine.advanceTime(0.1);
    player.tick();
  }
}
const times = (engine: FakeEngine): number[] => engine.logs.map((l) => l.atSeconds);

describe('M11-4: click grid', () => {
  it('PB31: a beat is the unit of the time signature, and the dotted group of three in compound meters', () => {
    expect(quartersPerBeat({ num: 4, den: 4 })).toBe(1);
    expect(quartersPerBeat({ num: 2, den: 2 })).toBe(2);
    expect(quartersPerBeat({ num: 3, den: 8 })).toBe(0.5);
    expect(quartersPerBeat({ num: 5, den: 8 })).toBe(0.5);
    expect(quartersPerBeat({ num: 6, den: 8 })).toBe(1.5);
    expect(quartersPerBeat({ num: 12, den: 8 })).toBe(1.5);
    expect(quartersPerBeat({ num: 9, den: 16 })).toBe(0.75);
  });

  it('PB32: clicks of a 4/4 bar are four beats 0.5 s apart, the first accented', () => {
    const { score } = oneBar();
    const clicks = clickTimes(score, buildSchedule(score));
    expect(clicks.map((c) => c.t)).toEqual([0, 0.5, 1, 1.5]);
    expect(clicks.map((c) => c.accent)).toEqual([true, false, false, false]);
  });

  it('PB33: 6/8 clicks twice per bar and a tempo of dotted quarter = 60 stretches the beat to a second', () => {
    const score = createEmptyScore({ numMeasures: 2, timeSig: { num: 6, den: 8 } });
    expect(clickTimes(score, buildSchedule(score)).map((c) => c.t)).toEqual([0, 0.75, 1.5, 2.25]);
    // a score is never changed after its schedule was built (the schedule is cached per score object): use a new one
    const slowScore = createEmptyScore({ numMeasures: 2, timeSig: { num: 6, den: 8 } });
    slowScore.measures[0].tempo = { bpm: 60, beatUnit: 1.5 };
    // quarter = 60 * 1.5 = 90 per minute; a click beat is 1.5 quarters = one second
    const slow = clickTimes(slowScore, buildSchedule(slowScore));
    expect(slow.map((c) => c.t)).toEqual([0, 1, 2, 3]);
  });

  it('PB34: playing from the middle of a bar keeps the beat grid of that bar', () => {
    const { score, ids } = oneBar();
    const sched = buildSchedule(score, { fromEventId: ids[2] });
    const clicks = clickTimes(score, sched);
    expect(clicks.map((c) => c.t)).toEqual([0, 0.5]);
    expect(clicks.map((c) => c.accent)).toEqual([false, false]);
  });

  it('PB35: the count-in bar is the bar at the play start, with its own meter and tempo', () => {
    const { score } = oneBar();
    expect(countInBar(score, buildSchedule(score))).toEqual({ beats: 4, beatSeconds: 0.5 });
    const waltz = createEmptyScore({ numMeasures: 1, timeSig: { num: 3, den: 4 } });
    expect(countInBar(waltz, buildSchedule(waltz))).toEqual({ beats: 3, beatSeconds: 0.5 });
  });
});

describe('M11-4: speed', () => {
  it('PB36: the speed factor is kept between 25 % and 150 %', () => {
    const { score } = oneBar();
    const player = new Player(score, new FakeEngine({ manualClock: true }));
    player.setSpeed(5);
    expect(player.speed).toBe(MAX_SPEED);
    player.setSpeed(0.01);
    expect(player.speed).toBe(MIN_SPEED);
    player.setSpeed(0.5);
    expect(player.speed).toBe(0.5);
  });

  it('PB37: at 50 % every note comes twice as late and lasts twice as long; the schedule is the same', async () => {
    const { score } = oneBar();
    const engine = new FakeEngine({ manualClock: true });
    const player = new Player(score, engine);
    player.setSpeed(0.5);
    await run(player, engine, 3.0);
    const t = times(engine);
    expect(t).toHaveLength(4);
    [0, 1, 2, 3].forEach((expected, i) => expect(t[i]).toBeCloseTo(expected, 6));
    expect(engine.logs[0].note.durationSeconds).toBeCloseTo(1.0, 9);
    expect(buildSchedule(score).totalSeconds).toBeCloseTo(2.0, 9);
  });

  it('PB38: at 100 % the timing is the written one', async () => {
    const { score } = oneBar();
    const engine = new FakeEngine({ manualClock: true });
    const player = new Player(score, engine);
    await run(player, engine, 2.0);
    const t = times(engine);
    [0, 0.5, 1, 1.5].forEach((expected, i) => expect(t[i]).toBeCloseTo(expected, 6));
  });
});

describe('M11-4: loop', () => {
  it('PB39: with the loop on the music repeats without a gap and the player keeps playing', async () => {
    const { score } = oneBar();
    const engine = new FakeEngine({ manualClock: true });
    const player = new Player(score, engine);
    player.setLoop(true);
    await run(player, engine, 7.0);
    expect(player.state).toBe('playing');
    const t = times(engine);
    const expected = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5];
    expected.forEach((e, i) => expect(t[i]).toBeCloseTo(e, 6));
    expect(player.position.seconds).toBeLessThan(2.0);
    player.stop();
  });

  it('PB40: without the loop the player stops at the end', async () => {
    const { score } = oneBar();
    const engine = new FakeEngine({ manualClock: true });
    const player = new Player(score, engine);
    await run(player, engine, 3.0);
    expect(player.state).toBe('idle');
    expect(engine.logs).toHaveLength(4);
  });

  it('PB41: a loop over a range repeats only that range, at any speed', async () => {
    const { score, ids } = oneBar();
    const engine = new FakeEngine({ manualClock: true });
    const player = new Player(score, engine);
    player.setLoop(true);
    player.setSpeed(0.5);
    await player.playRange(ids[0], ids[1]); // two quarters = 1.0 s of music = 2.0 s of engine time
    for (let i = 0; i < 70; i++) {
      engine.advanceTime(0.1);
      player.tick();
    }
    const t = times(engine);
    [0, 1, 2, 3, 4, 5].forEach((e, i) => expect(t[i]).toBeCloseTo(e, 6));
    expect(new Set(engine.logs.map((l) => l.note.midi)).size).toBe(1);
    expect(player.state).toBe('playing');
    player.stop();
  });
});

describe('M11-4: count-in and metronome', () => {
  it('PB42: one bar of clicks comes first and the music starts after it', async () => {
    const { score } = oneBar();
    const engine = new FakeEngine({ manualClock: true });
    const player = new Player(score, engine);
    player.setCountIn(1);
    await run(player, engine, 3.5);
    expect(engine.clicks.map((c) => c.atSeconds)).toEqual([0, 0.5, 1, 1.5]);
    expect(engine.clicks.map((c) => c.accent)).toEqual([true, false, false, false]);
    expect(times(engine)[0]).toBeCloseTo(2.0, 6);
    expect(player.position.seconds).toBeGreaterThanOrEqual(0);
  });

  it('PB43: without the count-in no click is played', async () => {
    const { score } = oneBar();
    const engine = new FakeEngine({ manualClock: true });
    const player = new Player(score, engine);
    await run(player, engine, 2.5);
    expect(engine.clicks).toHaveLength(0);
  });

  it('PB44: the metronome clicks on every beat of the music, in step with the notes', async () => {
    const { score } = oneBar();
    const engine = new FakeEngine({ manualClock: true });
    const player = new Player(score, engine);
    player.setMetronome(true);
    await run(player, engine, 2.5);
    expect(engine.clicks.map((c) => c.atSeconds).map((x) => Math.round(x * 1e6) / 1e6)).toEqual([0, 0.5, 1, 1.5]);
    expect(engine.logs).toHaveLength(4);
  });

  it('PB45: switching the metronome on while playing adds clicks without repeating notes', async () => {
    const { score } = oneBar();
    const engine = new FakeEngine({ manualClock: true });
    const player = new Player(score, engine);
    await player.play();
    engine.advanceTime(0.1);
    player.tick();
    player.setMetronome(true);
    for (let i = 0; i < 25; i++) {
      engine.advanceTime(0.1);
      player.tick();
    }
    expect(engine.logs).toHaveLength(4);
    expect(engine.clicks.length).toBeGreaterThan(0);
    expect(engine.clicks.length).toBeLessThanOrEqual(4);
  });
});
