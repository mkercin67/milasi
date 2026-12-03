// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Loads a SoundFont file (M13) into memory with a progress report. Pure apart from the `fetch` it is given, so tests
 * use a fake one.
 */

/** `fraction` is 0..1, or undefined when the server did not say how big the file is. */
type LoadProgress = (fraction: number | undefined) => void;

export async function loadSoundFontFile(url: string, onProgress?: LoadProgress, fetchFn: typeof fetch = fetch): Promise<ArrayBuffer> {
  const response = await fetchFn(url);
  if (!response.ok) throw new Error(`The SoundFont could not be loaded (${response.status} ${response.statusText}): ${url}`);
  const total = Number(response.headers.get('content-length')) || 0;
  if (!response.body) {
    const whole = await response.arrayBuffer();
    onProgress?.(1);
    return whole;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.byteLength;
    onProgress?.(total > 0 ? Math.min(1, received / total) : undefined);
  }
  const out = new Uint8Array(received);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  onProgress?.(1);
  return out.buffer;
}
