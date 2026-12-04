// SPDX-License-Identifier: GPL-3.0-or-later
import soundFontWorkletUrl from 'spessasynth_lib/dist/spessasynth_processor.min.js?url';
import { SoundFontEngine, ToneEngine, type AudioEngine, type SoundSource } from '../../playback';
import { loadSoundFontFile } from '../../playback/soundFontLoader';
import { SpessaSampleSynth } from '../../playback/spessaSynth';
import type { SoundFontStore } from '../../playback/soundStore';

/** The file of the standard sound (M13-0); the browser keeps it in its cache after the first load. */
export const STANDARD_SOUND_FONT_FILE = 'soundfonts/MuseScore_General.sf3';

/** Makes the engine of a sound source: sampled sounds from a SoundFont, or the built-in synth. */
export function createSoundEngine(
  source: SoundSource,
  progress: (fraction: number | undefined) => void,
  store: SoundFontStore
): AudioEngine {
  if (source.kind === 'builtin') return new ToneEngine();
  const loadBank = async (): Promise<ArrayBuffer> => {
    if (source.kind === 'standard') return loadSoundFontFile(`${import.meta.env.BASE_URL}${STANDARD_SOUND_FONT_FILE}`, progress);
    const file = await store.load();
    if (!file) throw new Error('The SoundFont file of the user is not in the browser any more');
    progress(1);
    return file.data;
  };
  return new SoundFontEngine(new SpessaSampleSynth({ workletUrl: soundFontWorkletUrl, loadBank }));
}
