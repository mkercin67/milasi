// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * MP3 file writer (M29): the rendered audio channels through LAME (the `wasm-media-encoders` package, loaded only when an MP3 is
 * asked for, so the first screen does not carry its ~130 KB). Constant bit rate 192 kbit/s, the same audio as the WAV export.
 */

export const MP3_MIME = 'audio/mpeg';

/** Constant bit rate of the file in kbit/s. */
export const MP3_BITRATE = 192;
/** Frames handed to the encoder at a time. */
const BLOCK_FRAMES = 1152 * 64;

/**
 * Encodes one or two channels (all of the same length) as an MP3 file; more channels use the first two.
 * @throws when there is no channel or the channels differ in length.
 */
export async function encodeMp3(channels: readonly Float32Array[], sampleRate: number): Promise<Uint8Array> {
  if (channels.length === 0) throw new Error('encodeMp3: no channels');
  const frames = channels[0].length;
  if (channels.some((c) => c.length !== frames)) throw new Error('encodeMp3: channels differ in length');
  const used = channels.slice(0, 2);
  const { createMp3Encoder } = await import('wasm-media-encoders');
  const encoder = await createMp3Encoder();
  encoder.configure({ channels: used.length === 1 ? 1 : 2, sampleRate, bitrate: MP3_BITRATE });
  const parts: Uint8Array[] = [];
  for (let start = 0; start < frames; start += BLOCK_FRAMES) {
    const out = encoder.encode(used.map((c) => c.subarray(start, Math.min(frames, start + BLOCK_FRAMES))));
    if (out.length > 0) parts.push(out.slice());
  }
  const tail = encoder.finalize();
  if (tail.length > 0) parts.push(tail.slice());
  const total = parts.reduce((n, p) => n + p.length, 0);
  const bytes = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    bytes.set(p, at);
    at += p.length;
  }
  return bytes;
}
