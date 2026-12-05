// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The heavy part of the sound (Tone.js and the SoundFont synthesizer). Only `soundEngines.ts` loads this file, with a
 * dynamic import at the first play or export, so the editor opens without it (M14b-3).
 */
import soundFontWorkletUrl from 'spessasynth_lib/dist/spessasynth_processor.min.js?url';
import { SoundFontEngine, type AudioEngine, type SoundSource } from '../../playback';
import type { AudioTrigger } from '../../playback/exportAudio';
import { loadSoundFontFile } from '../../playback/soundFontLoader';
import { renderTriggersOffline, SpessaSampleSynth } from '../../playback/spessaSynth';
import type { SoundFontStore } from '../../playback/soundStore';
import { EXPORT_SAMPLE_RATE, EXPORT_TAIL_SECONDS, renderNotesOffline, ToneEngine } from '../../playback/toneEngine';

/** The file of the standard sound (M13-0); the browser keeps it in its cache after the first load. */
const STANDARD_SOUND_FONT_FILE = 'soundfonts/MuseScore_General.sf3';

/** Gives the bytes of the SoundFont of a source (a fresh copy every time: the synthesizer takes the buffer). */
function bankLoader(source: SoundSource, progress: (fraction: number | undefined) => void, store: SoundFontStore): () => Promise<ArrayBuffer> {
  return async () => {
    if (source.kind === 'standard') return loadSoundFontFile(`${import.meta.env.BASE_URL}${STANDARD_SOUND_FONT_FILE}`, progress);
    const file = await store.load();
    if (!file) throw new Error('The SoundFont file of the user is not in the browser any more');
    progress(1);
    // A copy, because the synthesizer takes the buffer it is given and the next export needs the file again.
    return file.data.slice(0);
  };
}

/** Makes the real engine of a sound source: sampled sounds from a SoundFont, or the built-in synth. */
export function createRealEngine(
  source: SoundSource,
  progress: (fraction: number | undefined) => void,
  store: SoundFontStore
): AudioEngine {
  if (source.kind === 'builtin') return new ToneEngine();
  return new SoundFontEngine(new SpessaSampleSynth({ workletUrl: soundFontWorkletUrl, loadBank: bankLoader(source, progress, store) }));
}

/**
 * Renders the notes of an audio export with the chosen sounds (M13-4). If the SoundFont cannot be used the built-in
 * sounds render the file instead, and `fellBack` says so.
 */
export async function renderExportAudioNow(
  triggers: readonly AudioTrigger[],
  totalSeconds: number,
  source: SoundSource,
  store: SoundFontStore
): Promise<{ channels: Float32Array[]; sampleRate: number; fellBack: boolean }> {
  if (source.kind !== 'builtin') {
    try {
      const rendered = await renderTriggersOffline(triggers, totalSeconds, {
        loadBank: bankLoader(source, () => undefined, store),
        sampleRate: EXPORT_SAMPLE_RATE,
        volume: 0.8,
        tailSeconds: EXPORT_TAIL_SECONDS,
      });
      return { ...rendered, fellBack: false };
    } catch (error) {
      console.warn('The SoundFont could not render the audio file, the built-in sounds are used:', error);
      return { ...(await renderNotesOffline(triggers, totalSeconds)), fellBack: true };
    }
  }
  return { ...(await renderNotesOffline(triggers, totalSeconds)), fellBack: false };
}
