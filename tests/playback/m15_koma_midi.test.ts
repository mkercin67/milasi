// SPDX-License-Identifier: GPL-3.0-or-later
// M15-3: a koma note is written to the MIDI file with a pitch bend of its channel.
import { describe, expect, it } from 'vitest';
import { createEmptyScore, createNote, createPitch } from '../../src/core/factory';
import type { Score } from '../../src/core/model';
import { exportMidi } from '../../src/playback/midiExport';
import { komaToAlter } from '../../src/turkish/koma';

function scoreOf(alters: number[]): Score {
  const score = createEmptyScore({ numMeasures: 1 } as never);
  score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = alters.map((a) =>
    createNote({ pitches: [createPitch('C', 4, a)], baseType: 'quarter' })
  );
  return score;
}

/** The positions of a byte sequence in the file. */
function find(bytes: Uint8Array, pattern: number[]): number[] {
  const found: number[] = [];
  for (let i = 0; i + pattern.length <= bytes.length; i++) if (pattern.every((b, j) => bytes[i + j] === b)) found.push(i);
  return found;
}

describe('M15-3 koma notes in the MIDI file', () => {
  it('KM1: a bakiye sharp is the next key bent 11 cents down, the bend is reset after the note', () => {
    const bytes = exportMidi(scoreOf([komaToAlter(4)]));
    // 89 cents above C4 (60): key 61 with a bend of -11 cents = wheel 7741 = 60 * 128 + 61
    expect(find(bytes, [0xe0, 61, 60])).toHaveLength(1);
    expect(find(bytes, [0x90, 61])).toHaveLength(1);
    expect(find(bytes, [0x80, 61])).toHaveLength(1);
    expect(find(bytes, [0xe0, 0, 64])).toHaveLength(1);
    // the bend comes before the note on, the reset after the note off
    expect(find(bytes, [0xe0, 61, 60])[0]).toBeLessThan(find(bytes, [0x90, 61])[0]);
    expect(find(bytes, [0xe0, 0, 64])[0]).toBeGreaterThan(find(bytes, [0x80, 61])[0]);
  });

  it('KM2: plain notes have no pitch bend in the file', () => {
    const bytes = exportMidi(scoreOf([0, 1, -1]));
    expect(find(bytes, [0xe0])).toEqual([]);
  });
});
