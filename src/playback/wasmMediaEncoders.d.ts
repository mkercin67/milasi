// SPDX-License-Identifier: GPL-3.0-or-later
// The part of wasm-media-encoders (MIT; LAME inside) that the MP3 export uses (M29).
declare module 'wasm-media-encoders' {
  export interface WasmMp3Encoder {
    /** `channels` 1 or 2, `sampleRate` of the input, `bitrate` in kbit/s (constant) or `vbrQuality` 0 (best) to 9.999. */
    configure(options: { channels: 1 | 2; sampleRate: number; bitrate?: number; vbrQuality?: number }): void;
    /** One array per channel, values -1..1. The result is owned by the encoder: copy it before the next call. */
    encode(samples: Float32Array[]): Uint8Array;
    finalize(): Uint8Array;
  }
  export function createMp3Encoder(): Promise<WasmMp3Encoder>;
}
