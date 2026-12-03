// SPDX-License-Identifier: GPL-3.0-or-later
// M13-2: loading a SoundFont file with a progress report.
import { describe, expect, it } from 'vitest';
import { loadSoundFontFile } from '../../src/playback/soundFontLoader';

function fakeFetch(chunks: number[][], headers: Record<string, string> = {}, status = 200): typeof fetch {
  return (async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const c of chunks) controller.enqueue(new Uint8Array(c));
        controller.close();
      },
    });
    return new Response(status === 200 ? stream : null, { status, statusText: status === 200 ? 'OK' : 'Not Found', headers });
  }) as unknown as typeof fetch;
}

describe('M13-2: loading a SoundFont file', () => {
  it('SL1: the bytes come back whole and the progress rises to 1 in steps of the chunks', async () => {
    const seen: Array<number | undefined> = [];
    const buf = await loadSoundFontFile('x.sf3', (f) => seen.push(f), fakeFetch([[1, 2], [3, 4], [5, 6, 7, 8]], { 'content-length': '8' }));
    expect(Array.from(new Uint8Array(buf))).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(seen).toEqual([0.25, 0.5, 1, 1]);
  });

  it('SL2: without a content length the progress is unknown while loading and 1 at the end', async () => {
    const seen: Array<number | undefined> = [];
    const buf = await loadSoundFontFile('x.sf3', (f) => seen.push(f), fakeFetch([[9], [8]]));
    expect(buf.byteLength).toBe(2);
    expect(seen).toEqual([undefined, undefined, 1]);
  });

  it('SL3: a missing file is an error that names the address', async () => {
    let message = '';
    try {
      await loadSoundFontFile('missing.sf3', undefined, fakeFetch([], {}, 404));
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toContain('missing.sf3');
    expect(message).toContain('404');
  });
});
