// SPDX-License-Identifier: GPL-3.0-or-later
// M13-3c-3: level meters that follow the notes.
import { describe, expect, it } from 'vitest';
import { FakeEngine } from '../../src/playback/fakeEngine';
import { METER_DECAY_SECONDS, METER_RELEASE_SECONDS, createMeterIndex, meterLevels, noteEnvelope } from '../../src/playback/meters';
import { EMPTY_MIXER, setMuted, setPartVolume, setSolo } from '../../src/playback/mixer';
import { Player } from '../../src/playback/player';
import { buildClarinetPianoPhrase } from '../fixtures/clarinetPianoOriginal';

const n = (partId: string, startSeconds: number, durationSeconds: number, velocity = 0.8) => ({ partId, startSeconds, durationSeconds, velocity });

describe('M13-3c-3 level meters', () => {
  it('ME1: a note rises at once to its velocity, falls slowly while it sounds, falls to zero after its end, and is nothing before its start', () => {
    expect(noteEnvelope(-0.01, 1)).toBe(0);
    expect(noteEnvelope(0, 1)).toBe(1);
    expect(noteEnvelope(METER_DECAY_SECONDS, 2)).toBeCloseTo(Math.exp(-1), 10);
    expect(noteEnvelope(0.5, 1)).toBeGreaterThan(noteEnvelope(0.9, 1));
    const atEnd = noteEnvelope(1, 1);
    expect(noteEnvelope(1 + METER_RELEASE_SECONDS / 2, 1)).toBeCloseTo(atEnd / 2, 10);
    expect(noteEnvelope(1 + METER_RELEASE_SECONDS, 1)).toBe(0);
    expect(noteEnvelope(5, 1)).toBe(0);
  });

  it('ME2: the level of a part is the loudest of its notes at that time; other parts and notes not yet started do not count', () => {
    const index = createMeterIndex([n('a', 0, 1, 0.5), n('a', 0.5, 1, 0.9), n('b', 0.2, 1, 0.4), n('a', 3, 1, 1)]);
    const levels = meterLevels(index, 0.5);
    expect(levels.parts.get('a')).toBeCloseTo(0.9, 10);
    expect(levels.parts.get('b')).toBeCloseTo(0.4 * Math.exp(-0.3 / METER_DECAY_SECONDS), 10);
    expect(levels.master).toBeCloseTo(0.9, 10);
    expect(meterLevels(index, 2.5).parts.size).toBe(0);
    expect(meterLevels(index, 2.5).master).toBe(0);
  });

  it('ME3: a long note far back is still found, and a long silence gives zero', () => {
    const index = createMeterIndex([n('a', 0, 10, 1), ...Array.from({ length: 50 }, (_, i) => n('b', 1 + i * 0.1, 0.05, 0.3))]);
    expect(meterLevels(index, 9).parts.get('a')).toBeCloseTo(Math.exp(-9 / METER_DECAY_SECONDS), 10);
    expect(meterLevels(index, 30).master).toBe(0);
    expect(meterLevels(createMeterIndex([]), 1).master).toBe(0);
  });

  it('ME4: mute, solo and volume of the mixer apply: a muted part shows 0, a part that is not soloed shows 0, the volume scales the level', () => {
    const index = createMeterIndex([n('a', 0, 1, 0.8), n('b', 0, 1, 0.8)]);
    expect(meterLevels(index, 0, setMuted(EMPTY_MIXER, 'a', true)).parts.has('a')).toBe(false);
    expect(meterLevels(index, 0, setMuted(EMPTY_MIXER, 'a', true)).parts.get('b')).toBeCloseTo(0.8, 10);
    const soloB = meterLevels(index, 0, setSolo(EMPTY_MIXER, 'b', true));
    expect(soloB.parts.has('a')).toBe(false);
    expect(soloB.parts.get('b')).toBeCloseTo(0.8, 10);
    expect(meterLevels(index, 0, setPartVolume(EMPTY_MIXER, 'a', 0.5)).parts.get('a')).toBeCloseTo(0.4, 10);
    expect(meterLevels(index, 0, setPartVolume(EMPTY_MIXER, 'a', 0)).parts.get('a') ?? 0).toBe(0);
  });

  it('ME5: the master level is the loudest part and never above 1', () => {
    const index = createMeterIndex([n('a', 0, 1, 1), n('b', 0, 1, 0.3)]);
    const levels = meterLevels(index, 0);
    expect(levels.master).toBe(1);
    expect(Math.max(...levels.parts.values())).toBeLessThanOrEqual(1);
  });

  it('ME6: the player shows zero when it does not play, and levels that follow the music while it plays; a mute is seen at once', async () => {
    const score = buildClarinetPianoPhrase();
    const engine = new FakeEngine({ manualClock: true });
    const player = new Player(score, engine);
    expect(player.levelsNow().master).toBe(0);
    await player.play();
    engine.advanceTime(0.05);
    player.tick();
    const playing = player.levelsNow();
    expect(playing.master).toBeGreaterThan(0);
    expect(playing.parts.get(score.parts[0].id)).toBeGreaterThan(0);
    player.setMixer(setMuted(EMPTY_MIXER, score.parts[0].id, true));
    expect(player.levelsNow().parts.has(score.parts[0].id)).toBe(false);
    player.pause();
    expect(player.levelsNow().master).toBe(0);
    player.stop();
    expect(player.levelsNow().master).toBe(0);
  });

  it('ME7: between two ticks the levels follow the engine clock; the level falls as time goes on', async () => {
    const score = buildClarinetPianoPhrase();
    const engine = new FakeEngine({ manualClock: true });
    const player = new Player(score, engine);
    await player.play();
    engine.advanceTime(0.01);
    player.tick();
    const first = player.levelsNow().parts.get(score.parts[0].id) ?? 0;
    engine.advanceTime(0.3);
    const later = player.levelsNow().parts.get(score.parts[0].id) ?? 0;
    expect(first).toBeGreaterThan(0);
    expect(later).toBeLessThan(first);
  });
});
