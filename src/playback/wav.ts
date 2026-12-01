// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * WAV file writer (M11-5): 16-bit PCM, little endian, channels interleaved. Pure: no audio API needed.
 */

/** Largest data size a classic WAV header can describe. */
const MAX_DATA_BYTES = 0xffffffff - 36;

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
}

/** Sample in -1..1 to a signed 16-bit integer (values outside the range are clipped). */
export function toInt16(sample: number): number {
  const clipped = Math.max(-1, Math.min(1, sample));
  return clipped < 0 ? Math.round(clipped * 0x8000) : Math.round(clipped * 0x7fff);
}

/**
 * Encodes channels (all of the same length) as a WAV file. Returns the bytes of the whole file.
 * @throws when there is no channel, the channels differ in length or the file would be too large for a WAV header.
 */
export function encodeWav(channels: readonly Float32Array[], sampleRate: number): Uint8Array {
  if (channels.length === 0) throw new Error('encodeWav: no channels');
  const frames = channels[0].length;
  if (channels.some((c) => c.length !== frames)) throw new Error('encodeWav: channels differ in length');
  const dataBytes = frames * channels.length * 2;
  if (dataBytes > MAX_DATA_BYTES) throw new Error('encodeWav: audio too long for a WAV file');

  const bytes = new Uint8Array(44 + dataBytes);
  const view = new DataView(bytes.buffer);
  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // size of the fmt chunk
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, channels.length, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels.length * 2, true); // byte rate
  view.setUint16(32, channels.length * 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  for (let i = 0; i < frames; i++) {
    for (const channel of channels) {
      view.setInt16(offset, toInt16(channel[i]), true);
      offset += 2;
    }
  }
  return bytes;
}
