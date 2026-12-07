// SPDX-License-Identifier: GPL-3.0-or-later
// M29: MP3 export (LAME as WebAssembly). See docs/design/m29-mp3.md.
import { describe, expect, it } from 'vitest';
import { createEmptyScore } from '../../src/core/factory';
import { mp3FileName, wavFileName } from '../../src/playback/exportAudio';
import { encodeMp3, MP3_BITRATE } from '../../src/playback/mp3';
import { encodeWav } from '../../src/playback/wav';

const RATE = 44100;
const sine = (seconds: number, hz: number): Float32Array => {
  const out = new Float32Array(Math.round(seconds * RATE));
  for (let i = 0; i < out.length; i++) out[i] = 0.5 * Math.sin((2 * Math.PI * hz * i) / RATE);
  return out;
};
/** An MP3 stream starts with an ID3 tag or with a frame sync (eleven set bits). */
const looksLikeMp3 = (b: Uint8Array): boolean => (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0);

describe('M29: MP3 export', () => {
  it('MP1: stereo audio becomes an MP3 stream of about the chosen bit rate, far smaller than the WAV', async () => {
    const ch = [sine(2, 440), sine(2, 660)];
    const mp3 = await encodeMp3(ch, RATE);
    expect(looksLikeMp3(mp3)).toBe(true);
    const perSecond = mp3.length / 2;
    expect(perSecond).toBeGreaterThan((MP3_BITRATE * 1000) / 8 / 1.5);
    expect(perSecond).toBeLessThan(((MP3_BITRATE * 1000) / 8) * 1.5);
    expect(mp3.length).toBeLessThan(encodeWav(ch, RATE).length / 4);
  }, 30000);

  it('MP2: mono audio works and a longer one than one block is encoded in full', async () => {
    const mp3 = await encodeMp3([sine(6, 330)], RATE);
    expect(looksLikeMp3(mp3)).toBe(true);
    expect(mp3.length / 6).toBeGreaterThan(8000);
  }, 30000);

  it('MP3: no channel and channels of different length are refused', async () => {
    await expect(encodeMp3([], RATE)).rejects.toThrow(/no channels/);
    await expect(encodeMp3([sine(1, 440), sine(0.5, 440)], RATE)).rejects.toThrow(/differ/);
  });

  it('MP4: the file name is the WAV name with .mp3', () => {
    const score = createEmptyScore({ measures: 1 });
    expect(mp3FileName(score)).toBe(wavFileName(score).replace(/\.wav$/, '.mp3'));
  });
});
