// SPDX-License-Identifier: GPL-3.0-or-later
import * as Tone from 'tone';
import { AudioEngine, TriggerNote } from './types';
import { TIMBRE_FAMILIES, TimbreFamily } from './mixer';

interface TimbreSpec {
  oscillator: 'triangle' | 'sine' | 'sawtooth' | 'square';
  envelope: { attack: number; decay: number; sustain: number; release: number };
  /** Static level offset in dB so the families sit at a similar loudness. */
  levelDb: number;
}

/** Built-in synth palette (no samples). Families map from Part.instrument in mixer.ts. */
const TIMBRES: Record<TimbreFamily, TimbreSpec> = {
  other: { oscillator: 'triangle', envelope: { attack: 0.005, decay: 0.3, sustain: 0.2, release: 0.4 }, levelDb: 0 },
  keyboard: { oscillator: 'triangle', envelope: { attack: 0.005, decay: 0.4, sustain: 0.15, release: 0.5 }, levelDb: 0 },
  voice: { oscillator: 'sine', envelope: { attack: 0.04, decay: 0.1, sustain: 0.7, release: 0.3 }, levelDb: 0 },
  strings: { oscillator: 'sawtooth', envelope: { attack: 0.06, decay: 0.1, sustain: 0.6, release: 0.35 }, levelDb: -12 },
  winds: { oscillator: 'square', envelope: { attack: 0.03, decay: 0.1, sustain: 0.6, release: 0.2 }, levelDb: -14 },
};

/** The synth of one timbre family (used live and for the audio export, so both sound the same). */
function createFamilySynth(family: TimbreFamily): Tone.PolySynth {
  const spec = TIMBRES[family];
  const synth = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: spec.oscillator },
    envelope: spec.envelope,
  });
  synth.maxPolyphony = 32;
  synth.volume.value = spec.levelDb;
  return synth;
}

/** Short plucked sound for pizzicato notes (M11-3). */
function createPluckSynth(): Tone.PolySynth {
  const pluck = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: 'triangle' },
    envelope: { attack: 0.002, decay: 0.25, sustain: 0, release: 0.1 },
  });
  pluck.maxPolyphony = 32;
  pluck.volume.value = -4;
  return pluck;
}

/** A note to render and the time (seconds from the start of the file) it starts. */
export interface OfflineNote {
  note: TriggerNote;
  atSeconds: number;
}

/** Sample rate of exported audio files. */
export const EXPORT_SAMPLE_RATE = 44100;
/** Silence kept after the last note so releases are not cut. */
export const EXPORT_TAIL_SECONDS = 1.5;

/**
 * Renders notes to audio faster than real time with the same synths, limiter and volume as live playback (M11-5).
 * Returns one array of samples per channel (stereo, the sound is the same in both).
 */
export async function renderNotesOffline(
  notes: readonly OfflineNote[],
  totalSeconds: number,
  volume: number = 0.8
): Promise<{ channels: Float32Array[]; sampleRate: number }> {
  const duration = Math.max(0.1, totalSeconds) + EXPORT_TAIL_SECONDS;
  const buffer = await Tone.Offline(
    () => {
      const limiter = new Tone.Limiter(-1).toDestination();
      const volumeNode = new Tone.Volume(volume <= 0.0001 ? -100 : 20 * Math.log10(volume));
      volumeNode.connect(limiter);
      const synths = new Map<TimbreFamily, Tone.PolySynth>();
      for (const family of TIMBRE_FAMILIES) {
        const synth = createFamilySynth(family);
        synth.connect(volumeNode);
        synths.set(family, synth);
      }
      const pluck = createPluckSynth();
      pluck.connect(volumeNode);

      for (const { note, atSeconds } of notes) {
        const synth = note.style === 'plucked' ? pluck : synths.get(note.timbre ?? 'other');
        if (!synth) continue;
        const freq = 440 * Math.pow(2, (note.midi - 69 + (note.detuneCents ?? 0) / 100) / 12);
        const velocity = Math.max(0.01, Math.min(1.0, note.velocity * (note.gain ?? 1)));
        synth.triggerAttackRelease(freq, Math.max(0.02, note.durationSeconds), atSeconds, velocity);
      }
    },
    duration,
    2,
    EXPORT_SAMPLE_RATE
  );
  const channels: Float32Array[] = [];
  for (let c = 0; c < buffer.numberOfChannels; c++) channels.push(buffer.getChannelData(c).slice());
  return { channels, sampleRate: buffer.sampleRate };
}

/**
 * Real WebAudio implementation of AudioEngine powered by Tone.js.
 * This is the ONLY file in the entire codebase that imports Tone.
 */
export class ToneEngine implements AudioEngine {
  private _synths: Map<TimbreFamily, Tone.PolySynth> = new Map();
  /** Short plucked sound for pizzicato notes (M11-3), shared by all families. */
  private _pluckSynth: Tone.PolySynth | null = null;
  /** Metronome click (M11-4): a very short high tone. */
  private _clickSynth: Tone.Synth | null = null;
  private _limiter: Tone.Limiter | null = null;
  private _volumeNode: Tone.Volume | null = null;
  private _volume: number = 0.8;
  private _initialized: boolean = false;

  async ready(): Promise<void> {
    if (!this._initialized) {
      await Tone.start();

      this._limiter = new Tone.Limiter(-1).toDestination();
      this._volumeNode = new Tone.Volume(this._gainToDb(this._volume));
      this._volumeNode.connect(this._limiter);

      for (const family of TIMBRE_FAMILIES) {
        const synth = createFamilySynth(family);
        synth.connect(this._volumeNode);
        this._synths.set(family, synth);
      }

      const pluck = createPluckSynth();
      pluck.connect(this._volumeNode);
      this._pluckSynth = pluck;

      const click = new Tone.Synth({
        oscillator: { type: 'sine' },
        envelope: { attack: 0.001, decay: 0.03, sustain: 0, release: 0.02 },
      });
      click.volume.value = -6;
      click.connect(this._volumeNode);
      this._clickSynth = click;

      this._initialized = true;
    } else {
      if (Tone.getContext().state !== 'running') {
        await Tone.start();
      }
    }
  }

  trigger(note: TriggerNote, atSeconds: number): void {
    const synth = note.style === 'plucked' && this._pluckSynth ? this._pluckSynth : this._synths.get(note.timbre ?? 'other');
    if (!synth) return;

    // Convert MIDI pitch + cents into exact frequency
    const semitones = note.midi - 69 + (note.detuneCents ?? 0) / 100;
    const freq = 440 * Math.pow(2, semitones / 12);
    const duration = Math.max(0.02, note.durationSeconds);
    const velocity = Math.max(0.01, Math.min(1.0, note.velocity * (note.gain ?? 1)));

    try {
      synth.triggerAttackRelease(freq, duration, atSeconds, velocity);
    } catch {
      // Ignore scheduling errors if context state was interrupted
    }
  }

  click(accent: boolean, atSeconds: number, level: number = 1): void {
    if (!this._clickSynth || level <= 0) return;
    try {
      this._clickSynth.triggerAttackRelease(accent ? 1760 : 1175, 0.03, atSeconds, (accent ? 1 : 0.7) * Math.min(1, level));
    } catch {
      // Ignore scheduling errors if context state was interrupted
    }
  }

  stopAll(): void {
    for (const synth of [...this._synths.values(), ...(this._pluckSynth ? [this._pluckSynth] : [])]) {
      try {
        synth.releaseAll();
      } catch {
        // Ignore errors
      }
    }
  }

  setVolume(v: number): void {
    this._volume = Math.max(0, Math.min(1, v));
    if (this._volumeNode) {
      this._volumeNode.volume.value = this._gainToDb(this._volume);
    }
  }

  now(): number {
    return Tone.now();
  }

  dispose(): void {
    for (const synth of [...this._synths.values(), ...(this._pluckSynth ? [this._pluckSynth] : [])]) {
      try {
        synth.releaseAll();
        synth.dispose();
      } catch {
        // Ignore
      }
    }
    this._synths.clear();
    this._pluckSynth = null;
    if (this._clickSynth) {
      try {
        this._clickSynth.dispose();
      } catch {
        // Ignore
      }
      this._clickSynth = null;
    }
    if (this._volumeNode) {
      try {
        this._volumeNode.dispose();
      } catch {
        // Ignore
      }
      this._volumeNode = null;
    }
    if (this._limiter) {
      try {
        this._limiter.dispose();
      } catch {
        // Ignore
      }
      this._limiter = null;
    }
    this._initialized = false;
  }

  private _gainToDb(gain: number): number {
    if (gain <= 0.0001) return -100;
    return 20 * Math.log10(gain);
  }
}
