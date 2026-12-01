// SPDX-License-Identifier: GPL-3.0-or-later
// M11-5: audio file export: the WAV writer and the list of notes that go into the file.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { applyTemplate } from '../../src/core/ensembleCommands';
import { createEmptyScore, createNote, createPitch } from '../../src/core/factory';
import type { Score } from '../../src/core/model';
import { audioTriggers, wavFileName } from '../../src/playback/exportAudio';
import { EMPTY_MIXER, setMuted, setPartVolume } from '../../src/playback/mixer';
import { buildSchedule } from '../../src/playback/schedule';
import { encodeWav, toInt16 } from '../../src/playback/wav';
import { ExportModal } from '../../src/ui/app/modals/ExportModal';
import { I18nProvider } from '../../src/ui/i18n';

const text = (bytes: Uint8Array, from: number, to: number): string => String.fromCharCode(...Array.from(bytes.slice(from, to)));

/** One 4/4 bar of four quarter notes at 120 bpm. */
function oneBar(): { score: Score; ids: string[] } {
  const score = createEmptyScore({ numMeasures: 1 });
  const evs = [0, 1, 2, 3].map(() => createNote({ pitches: [createPitch('C', 5, 0)], baseType: 'quarter' }));
  score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = evs;
  return { score, ids: evs.map((e) => e.id) };
}

describe('M11-5: WAV writer', () => {
  it('PB50: the header describes a 16-bit stereo PCM file of the right size', () => {
    const left = new Float32Array([0, 0.5, -0.5]);
    const right = new Float32Array([0, 0.25, -0.25]);
    const bytes = encodeWav([left, right], 44100);
    const view = new DataView(bytes.buffer);
    expect(bytes.length).toBe(44 + 3 * 2 * 2);
    expect(text(bytes, 0, 4)).toBe('RIFF');
    expect(view.getUint32(4, true)).toBe(bytes.length - 8);
    expect(text(bytes, 8, 16)).toBe('WAVEfmt ');
    expect(view.getUint16(20, true)).toBe(1); // PCM
    expect(view.getUint16(22, true)).toBe(2); // channels
    expect(view.getUint32(24, true)).toBe(44100);
    expect(view.getUint32(28, true)).toBe(44100 * 4); // byte rate
    expect(view.getUint16(32, true)).toBe(4); // block align
    expect(view.getUint16(34, true)).toBe(16);
    expect(text(bytes, 36, 40)).toBe('data');
    expect(view.getUint32(40, true)).toBe(12);
  });

  it('PB51: samples are interleaved left then right and scaled to 16 bits', () => {
    const bytes = encodeWav([new Float32Array([0, 1, -1]), new Float32Array([0.5, 0, 0])], 8000);
    const view = new DataView(bytes.buffer);
    const sample = (i: number): number => view.getInt16(44 + i * 2, true);
    expect([sample(0), sample(1)]).toEqual([0, 16384]); // frame 0: L = 0, R = 0.5
    expect([sample(2), sample(3)]).toEqual([32767, 0]); // frame 1: L = 1
    expect([sample(4), sample(5)]).toEqual([-32768, 0]); // frame 2: L = -1
  });

  it('PB52: samples outside the range are clipped, not wrapped around', () => {
    expect(toInt16(2)).toBe(32767);
    expect(toInt16(-3)).toBe(-32768);
    expect(toInt16(0)).toBe(0);
  });

  it('PB53: no channel, or channels of different length, is refused', () => {
    expect(() => encodeWav([], 44100)).toThrow();
    expect(() => encodeWav([new Float32Array(2), new Float32Array(3)], 44100)).toThrow();
  });

  it('PB54: a mono file and an empty file are valid', () => {
    expect(encodeWav([new Float32Array(0)], 44100).length).toBe(44);
    expect(new DataView(encodeWav([new Float32Array(4)], 22050).buffer).getUint16(22, true)).toBe(1);
  });
});

describe('M11-5: notes of the audio file', () => {
  it('PB55: the whole score gives every scheduled note at its written time, and the written length', () => {
    const { score } = oneBar();
    const { triggers, totalSeconds } = audioTriggers(score);
    expect(triggers.map((t) => t.atSeconds)).toEqual([0, 0.5, 1, 1.5]);
    expect(totalSeconds).toBeCloseTo(2.0, 9);
    expect(triggers[0].note.midi).toBe(buildSchedule(score).notes[0].midi);
    expect(triggers[0].note.timbre).toBeDefined();
  });

  it('PB56: a range exports only its notes, counted from the first note of the range', () => {
    const { score, ids } = oneBar();
    const { triggers, totalSeconds } = audioTriggers(score, { fromEventId: ids[1], toEventId: ids[2] });
    expect(triggers.map((t) => t.atSeconds)).toEqual([0, 0.5]);
    expect(totalSeconds).toBeCloseTo(1.0, 9);
  });

  it('PB57: the mixer applies: a muted part is left out and the part volume is the gain', () => {
    const score = structuredClone(applyTemplate('voicePiano').apply(createEmptyScore({ measures: 1 })));
    const m = score.measures[0].id;
    score.parts.forEach((part, i) => {
      part.staves[0].measures[m].voices[0].events = [createNote({ pitches: [createPitch(i === 0 ? 'C' : 'G', 4)], baseType: 'whole' })];
    });
    const [voice, piano] = score.parts.map((p) => p.id);
    const muted = audioTriggers(score, { mixer: setMuted(EMPTY_MIXER, voice, true) });
    expect(muted.triggers).toHaveLength(1);
    const halved = audioTriggers(score, { mixer: setPartVolume(EMPTY_MIXER, piano, 0.5) });
    expect(halved.triggers.map((t) => t.note.gain).sort()).toEqual([0.5, 1]);
  });

  it('PB58: pizzicato notes keep their style in the file', () => {
    const { score } = oneBar();
    score.parts[0].instrument = 'violin';
    const first = score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events[0];
    first.texts = [{ text: 'pizz.', style: 'technique', placement: 'above' }];
    const { triggers } = audioTriggers(score);
    expect(triggers.every((t) => t.note.style === 'plucked')).toBe(true);
  });

  it('PB59: the file name is the score name with .wav', () => {
    const { score } = oneBar();
    expect(wavFileName(score).endsWith('.wav')).toBe(true);
  });
});

describe('M11-5: export dialog', () => {
  it('PB60: the export dialog offers the audio file next to MIDI', () => {
    const html = renderToStaticMarkup(
      <I18nProvider initialLanguage="tr">
        <ExportModal isOpen onClose={() => undefined} onChoose={() => undefined} />
      </I18nProvider>
    );
    expect(html).toContain('data-testid="export-wav"');
    expect(html).toContain('Ses (.wav)');
    expect(html).toContain('data-testid="export-midi"');
  });
});
