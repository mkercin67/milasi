// SPDX-License-Identifier: GPL-3.0-or-later
// M28: MIDI keyboard input: message reading, spelling, chord grouping. See docs/design/m28-midi-input.md.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { changePitch } from '../../src/core/commands';
import { createEmptyScore } from '../../src/core/factory';
import { defaultCursor, enterNote } from '../../src/core/input';
import { CHORD_WINDOW_MS, KeyGrouper, parseMidiMessage, pitchFromMidiKey } from '../../src/io/midiInput';

describe('M28: MIDI keyboard input', () => {
  it('MI1: note on and note off are read; other messages and short ones are ignored', () => {
    expect(parseMidiMessage([0x90, 60, 100])).toEqual({ type: 'on', key: 60, velocity: 100, channel: 0 });
    expect(parseMidiMessage([0x93, 64, 1])).toEqual({ type: 'on', key: 64, velocity: 1, channel: 3 });
    expect(parseMidiMessage([0x90, 60, 0])?.type).toBe('off');
    expect(parseMidiMessage([0x80, 60, 64])?.type).toBe('off');
    expect(parseMidiMessage([0xb0, 64, 127])).toBeNull();
    expect(parseMidiMessage([0x90, 60])).toBeNull();
    expect(parseMidiMessage(null)).toBeNull();
    expect(parseMidiMessage(new Uint8Array([0x90, 200, 100]))).toBeNull();
  });

  it('MI2: keys are spelled with sharps, or with flats in a flat key', () => {
    expect(pitchFromMidiKey(60, 0)).toEqual({ step: 'C', octave: 4, alter: 0 });
    expect(pitchFromMidiKey(71, 0)).toEqual({ step: 'B', octave: 4, alter: 0 });
    expect(pitchFromMidiKey(59, 0)).toEqual({ step: 'B', octave: 3, alter: 0 });
    expect(pitchFromMidiKey(61, 0)).toEqual({ step: 'C', octave: 4, alter: 1 });
    expect(pitchFromMidiKey(61, 2)).toEqual({ step: 'C', octave: 4, alter: 1 });
    expect(pitchFromMidiKey(61, -2)).toEqual({ step: 'D', octave: 4, alter: -1 });
    expect(pitchFromMidiKey(70, -1)).toEqual({ step: 'B', octave: 4, alter: -1 });
    expect(pitchFromMidiKey(0, 0)).toEqual({ step: 'C', octave: -1, alter: 0 });
  });

  it('MI3: a transposing staff is written that far from the key pressed', () => {
    // a clarinet in B flat sounds a whole tone above what is written: the key for sounding D is written C
    expect(pitchFromMidiKey(62, 0, 2)).toEqual({ step: 'C', octave: 4, alter: 0 });
  });

  describe('key grouping', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('MI4: keys pressed together make one sorted group, later keys another', () => {
      const groups: number[][] = [];
      const g = new KeyGrouper((keys) => groups.push(keys));
      g.push(67);
      g.push(60);
      g.push(64);
      g.push(60);
      vi.advanceTimersByTime(CHORD_WINDOW_MS + 1);
      expect(groups).toEqual([[60, 64, 67]]);
      g.push(72);
      vi.advanceTimersByTime(CHORD_WINDOW_MS + 1);
      expect(groups).toEqual([[60, 64, 67], [72]]);
    });

    it('MI5: nothing is delivered before the window ends, and a disposed grouper delivers nothing', () => {
      const groups: number[][] = [];
      const g = new KeyGrouper((keys) => groups.push(keys));
      g.push(60);
      vi.advanceTimersByTime(CHORD_WINDOW_MS - 5);
      expect(groups).toEqual([]);
      g.dispose();
      vi.advanceTimersByTime(100);
      expect(groups).toEqual([]);
    });
  });

  it('MI6: a chord from the keyboard is entered as one note with the three pitches', () => {
    const score = createEmptyScore({ measures: 1 });
    const cursor = defaultCursor(score)!;
    const pitches = [60, 64, 67].map((k) => pitchFromMidiKey(k, 0));
    const entered = enterNote(cursor, { baseType: 'quarter', pitch: pitches[0], eventId: 'chord-1' }).apply(score);
    const chord = changePitch('chord-1', pitches).apply(entered);
    const events = chord.parts[0].staves[0].measures[chord.measures[0].id].voices[0].events;
    const note = events.find((e) => e.id === 'chord-1');
    expect(note?.kind === 'note' ? note.pitches.map((p) => p.step) : []).toEqual(['C', 'E', 'G']);
  });
});
