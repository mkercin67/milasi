// SPDX-License-Identifier: GPL-3.0-or-later
// M11-6: acceptance of playback. The acceptance pieces are played through the Player into a FakeEngine and
// compared note by note with the schedule: fermata hold (BWV 140), hairpin ramp (Meditation), trills (BWV 772,
// K. 545), pizzicato (text marks phrase).
import { describe, expect, it } from 'vitest';
import type { NoteEvent, Score } from '../../src/core/model';
import { FakeEngine } from '../../src/playback/fakeEngine';
import { audioTriggers } from '../../src/playback/exportAudio';
import { Player } from '../../src/playback/player';
import { buildSchedule } from '../../src/playback/schedule';
import type { ScheduledNote } from '../../src/playback/types';
import { buildBachBwv140Mm1to6 } from '../fixtures/bachBwv140Mm1to6';
import { buildBreidenbachMeditationMm13to21 } from '../fixtures/breidenbachMeditationMm13to21';
import { buildBwv772Mm1to7 } from '../fixtures/bwv772Mm1to7';
import { buildK545Mm1to7 } from '../fixtures/mozartK545Mm1to7';
import { buildTextMarksPhrase } from '../fixtures/textMarksOriginal';

/** Every event of the score in file order with the id of its staff measure. */
function allEvents(score: Score): NoteEvent[] {
  const out: NoteEvent[] = [];
  for (const part of score.parts)
    for (const staff of part.staves)
      for (const m of score.measures)
        for (const voice of staff.measures[m.id]?.voices ?? []) for (const ev of voice.events) out.push(ev as NoteEvent);
  return out;
}

/** A copy of the score without fermatas and ornaments: what the schedule was before M11. */
function plainCopy(score: Score): Score {
  const copy = structuredClone(score);
  for (const ev of allEvents(copy)) {
    const rec = ev as unknown as Record<string, unknown>;
    delete rec.fermata;
    delete rec.ornament;
  }
  return copy;
}

const idsOf = (n: ScheduledNote): string[] => (Array.isArray(n.eventId) ? n.eventId : [n.eventId]);
const notesOf = (notes: ScheduledNote[], eventId: string): ScheduledNote[] => notes.filter((n) => idsOf(n).includes(eventId));

/** Plays the whole piece and returns the engine; the clock runs in steps of 0.1 s. */
async function playThrough(score: Score): Promise<FakeEngine> {
  const engine = new FakeEngine({ manualClock: true });
  const player = new Player(score, engine);
  await player.play();
  const total = buildSchedule(score).totalSeconds;
  const steps = Math.ceil((total + 1) / 0.1);
  for (let i = 0; i < steps; i++) {
    engine.advanceTime(0.1);
    player.tick();
  }
  player.stop();
  return engine;
}

describe('M11-6: playback acceptance', () => {
  it('PB61: the Meditation is played note for note as scheduled', async () => {
    const score = buildBreidenbachMeditationMm13to21();
    const schedule = buildSchedule(score);
    const engine = await playThrough(score);
    expect(engine.logs.length).toBe(schedule.notes.length);
    const sorted = [...schedule.notes].sort((a, b) => a.startSeconds - b.startSeconds);
    const logged = [...engine.logs].sort((a, b) => a.atSeconds - b.atSeconds);
    sorted.forEach((n, i) => {
      expect(logged[i].note.midi).toBe(n.midi);
      expect(logged[i].note.velocity).toBeCloseTo(n.velocity, 9);
      expect(logged[i].atSeconds).toBeGreaterThanOrEqual(0);
    });
  });

  it('PB62: the crescendo of the Meditation (mm. 15-16) rises from the pp of m. 14 to the f of m. 17', () => {
    const score = buildBreidenbachMeditationMm13to21();
    const notes = buildSchedule(score).notes;
    const staff = score.parts[0].staves[0];
    const first = (m: number, i = 0): number => notesOf(notes, staff.measures[score.measures[m].id].voices[0].events[i].id)[0].velocity;
    // measure indexes: m. 14 = 1, m. 15 = 2 (one whole-note chord), m. 16 = 3 (four quarters), m. 17 = 4
    const ramp = [first(1), first(2), first(3, 0), first(3, 1), first(3, 2), first(3, 3)];
    for (let i = 1; i < ramp.length; i++) expect(ramp[i]).toBeGreaterThanOrEqual(ramp[i - 1]);
    expect(ramp[ramp.length - 1]).toBeGreaterThan(ramp[0]);
    expect(first(4)).toBeGreaterThan(first(1));
  });

  it('PB63: BWV 140 holds every fermata note for twice its length and the whole piece gets longer', () => {
    const score = buildBachBwv140Mm1to6();
    const plain = plainCopy(score);
    const withHold = buildSchedule(score);
    const without = buildSchedule(plain);
    expect(withHold.totalSeconds).toBeGreaterThan(without.totalSeconds);
    const fermatas = allEvents(score).filter((e) => e.fermata);
    expect(fermatas.length).toBeGreaterThan(0);
    for (const ev of fermatas) {
      const held = notesOf(withHold.notes, ev.id)[0];
      const normal = notesOf(without.notes, ev.id)[0];
      expect(held.durationSeconds).toBeCloseTo(normal.durationSeconds * 2, 6);
    }
  });

  it('PB64: BWV 772 and K. 545 trills start with the written note and stay inside its length', () => {
    for (const score of [buildBwv772Mm1to7(), buildK545Mm1to7()]) {
      const plain = buildSchedule(plainCopy(score));
      const played = buildSchedule(score);
      const trilled = allEvents(score).filter((e) => e.ornament);
      expect(trilled.length).toBeGreaterThan(0);
      let grew = 0;
      for (const ev of trilled) {
        const before = notesOf(plain.notes, ev.id);
        const after = notesOf(played.notes, ev.id).sort((a, b) => a.startSeconds - b.startSeconds);
        if (after.length > before.length) grew++;
        const written = plain.eventTimes.get(ev.id);
        const last = after[after.length - 1];
        // the plain note may sound a little over its written end (legato overlap): the group stays inside that
        const plainEnd = Math.max(...before.map((n) => n.startSeconds + n.durationSeconds));
        expect(last.startSeconds + last.durationSeconds).toBeLessThanOrEqual(plainEnd + 1e-6);
        expect(after[0].startSeconds).toBeCloseTo(written?.startSeconds ?? 0, 6);
      }
      expect(grew).toBeGreaterThan(0);
    }
  });

  it('PB65: the pizz. bar of the text marks phrase is plucked, the arco bar is not', async () => {
    const score = buildTextMarksPhrase();
    const staff = score.parts[0].staves[0];
    const styleOfBar = (m: number): Array<string | undefined> => {
      const notes = buildSchedule(score).notes;
      return staff.measures[score.measures[m].id].voices[0].events.map((e) => notesOf(notes, e.id)[0].style);
    };
    expect(styleOfBar(0).every((s) => s === undefined)).toBe(true);
    expect(styleOfBar(1).every((s) => s === undefined)).toBe(true);
    expect(styleOfBar(2).every((s) => s === 'plucked')).toBe(true);
    expect(styleOfBar(3).every((s) => s === undefined)).toBe(true);
    const engine = await playThrough(score);
    expect(engine.logs.filter((l) => l.note.style === 'plucked').length).toBe(4);
  });

  it('PB66: the audio file has the same notes as playback, with the pizzicato style kept', () => {
    for (const score of [buildTextMarksPhrase(), buildBwv772Mm1to7(), buildBachBwv140Mm1to6()]) {
      const schedule = buildSchedule(score);
      const { triggers, totalSeconds } = audioTriggers(score);
      expect(triggers.length).toBe(schedule.notes.length);
      expect(totalSeconds).toBeCloseTo(schedule.totalSeconds, 9);
      expect(triggers.filter((t) => t.note.style === 'plucked').length).toBe(schedule.notes.filter((n) => n.style === 'plucked').length);
    }
  });

  it('PB67: every acceptance piece has finite times and positive lengths, in a schedule that ends after its last note', () => {
    const pieces = [
      buildBreidenbachMeditationMm13to21(),
      buildBachBwv140Mm1to6(),
      buildBwv772Mm1to7(),
      buildK545Mm1to7(),
      buildTextMarksPhrase(),
    ];
    for (const score of pieces) {
      const s = buildSchedule(score);
      expect(s.notes.length).toBeGreaterThan(0);
      for (const n of s.notes) {
        expect(Number.isFinite(n.startSeconds)).toBe(true);
        expect(n.startSeconds).toBeGreaterThanOrEqual(0);
        expect(n.durationSeconds).toBeGreaterThan(0);
        expect(n.velocity).toBeGreaterThan(0);
        expect(n.startSeconds + n.durationSeconds).toBeLessThanOrEqual(s.totalSeconds + 1e-6);
      }
    }
  });
});
