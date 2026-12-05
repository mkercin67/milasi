// SPDX-License-Identifier: GPL-3.0-or-later
// M15-8a: the AEU tuning of a score: a plain sharp sounds as 4 komas and a plain flat as 5 komas; nothing else changes.
import { describe, expect, it } from 'vitest';
import { createEmptyScore, createNote, createPitch } from '../../src/core/factory';
import type { PitchStep, Score } from '../../src/core/model';
import { validateScore } from '../../src/core/validate';
import { deserializeScore, serializeScore } from '../../src/io/json';
import { FakeEngine } from '../../src/playback/fakeEngine';
import { exportMidi } from '../../src/playback/midiExport';
import { pitchToMidi } from '../../src/playback/pitch';
import { PreviewPlayer } from '../../src/playback/preview';
import { buildSchedule } from '../../src/playback/schedule';
import { komaToAlter } from '../../src/turkish/koma';
import { isScoreTuning, soundingAlter } from '../../src/turkish/tuning';

function scoreOf(step: PitchStep, octave: number, alter: number, tuning?: 'aeu'): Score {
  const score = createEmptyScore({ numMeasures: 1 } as never);
  score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = [createNote({ pitches: [createPitch(step, octave, alter)], baseType: 'whole' })];
  if (tuning) score.meta.tuning = tuning;
  return score;
}

function find(bytes: Uint8Array, pattern: number[]): number[] {
  const found: number[] = [];
  for (let i = 0; i + pattern.length <= bytes.length; i++) if (pattern.every((b, j) => bytes[i + j] === b)) found.push(i);
  return found;
}

describe('M15-8a AEU tuning', () => {
  it('TA1: with AEU a plain sharp is 4 komas and a plain flat 5 komas; everything else, and every score with no tuning, is unchanged', () => {
    expect(soundingAlter(1, 'aeu')).toBeCloseTo(komaToAlter(4), 9);
    expect(soundingAlter(-1, 'aeu')).toBeCloseTo(komaToAlter(-5), 9);
    for (const a of [0, 2, -2, komaToAlter(1), komaToAlter(-1), komaToAlter(4), komaToAlter(8), komaToAlter(-5)]) {
      expect(soundingAlter(a, 'aeu')).toBe(a);
    }
    for (const a of [1, -1, 0, 2, komaToAlter(4)]) expect(soundingAlter(a)).toBe(a);
    expect(isScoreTuning('aeu')).toBe(true);
    expect(isScoreTuning('equal')).toBe(false);
    expect(isScoreTuning(undefined)).toBe(false);
  });

  it('TA2: pitchToMidi: C sharp and D flat reach the same pitch (key 60 plus 89 cents) with AEU, and 61 and 62-1 as before without it', () => {
    expect(pitchToMidi(createPitch('C', 4, 1), 'aeu')).toEqual({ midi: 60, detuneCents: 89 });
    expect(pitchToMidi(createPitch('D', 4, -1), 'aeu')).toEqual({ midi: 60, detuneCents: 89 });
    expect(pitchToMidi(createPitch('C', 4, 1))).toEqual({ midi: 61, detuneCents: 0 });
    expect(pitchToMidi(createPitch('D', 4, -1))).toEqual({ midi: 61, detuneCents: 0 });
  });

  it('TA3: the natural, the double signs and the koma signs sound the same with or without AEU', () => {
    for (const a of [0, 2, -2, komaToAlter(1), komaToAlter(-1), komaToAlter(5), komaToAlter(-8)]) {
      expect(pitchToMidi(createPitch('E', 4, a), 'aeu')).toEqual(pitchToMidi(createPitch('E', 4, a)));
    }
  });

  it('TA4: the schedule uses the score tuning: F sharp 5 is key 77 plus 89 cents with AEU and key 78 with none', () => {
    const on = buildSchedule(scoreOf('F', 5, 1, 'aeu')).notes[0];
    const off = buildSchedule(scoreOf('F', 5, 1)).notes[0];
    expect([on.midi, on.detuneCents]).toEqual([77, 89]);
    expect([off.midi, off.detuneCents ?? 0]).toEqual([78, 0]);
  });

  it('TA5: the MIDI file has the bend of the bakiye sharp with AEU and none for a plain sharp without it', () => {
    expect(find(exportMidi(scoreOf('C', 4, 1, 'aeu')), [0xe0, 61, 60])).toHaveLength(1);
    const plain = exportMidi(scoreOf('C', 4, 1));
    expect(find(plain, [0x90, 61])).toHaveLength(1);
    expect(find(plain, [0xe0, 61, 60])).toHaveLength(0);
  });

  it('TA6: the entry preview follows the tuning of the score', async () => {
    const engine = new FakeEngine();
    const preview = new PreviewPlayer(engine);
    preview.enabled = true;
    preview.tuning = 'aeu';
    preview.previewPitches([createPitch('C', 4, 1)]);
    await new Promise((r) => setTimeout(r, 20));
    expect(engine.logs.map((l) => [l.note.midi, l.note.detuneCents])).toEqual([[60, 89]]);
  });

  it('TA7: validation accepts AEU and no tuning and flags anything else', () => {
    expect(validateScore(scoreOf('C', 4, 0, 'aeu')).map((p) => p.code)).not.toContain('invalid-tuning');
    expect(validateScore(scoreOf('C', 4, 0)).map((p) => p.code)).not.toContain('invalid-tuning');
    const bad = scoreOf('C', 4, 0);
    (bad.meta as { tuning?: unknown }).tuning = 'pythagorean';
    expect(validateScore(bad).map((p) => p.code)).toContain('invalid-tuning');
  });

  it('TA8: the JSON file keeps the tuning, and an old file without it stays as it was', () => {
    expect(deserializeScore(serializeScore(scoreOf('C', 4, 1, 'aeu'))).meta.tuning).toBe('aeu');
    expect(deserializeScore(serializeScore(scoreOf('C', 4, 1))).meta.tuning).toBeUndefined();
  });
});
