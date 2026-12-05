// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The real sample synthesizer (M13-2): spessasynth_lib (Apache-2.0) plays a SoundFont in an AudioWorklet. All calls of
 * the library are in this file, so a change of the library stays here. It needs a browser (AudioContext), so it is not
 * unit tested; the engine above it is (soundFontEngine.ts).
 */
import { SoundBankLoader, SpessaSynthProcessor } from 'spessasynth_core';
import { WorkletSynthesizer } from 'spessasynth_lib';
import { pitchWheelValue, type SampleSynth } from './sampleSynth';
import { handOverAll } from './soundFontEngine';
import type { TriggerNote } from './types';

interface SpessaOptions {
  /** Address of `spessasynth_processor.min.js`, the audio worklet of the library. */
  workletUrl: string;
  /** Gives the bytes of the SoundFont file; called once, when the synthesizer starts. */
  loadBank: () => Promise<ArrayBuffer>;
}

/** How many channels are added for notes with a pitch bend of their own (M15-3): up to eight koma notes at once. */
const SPARE_CHANNEL_COUNT = 8;
/** MIDI controller 120: all sound off. */
const ALL_SOUND_OFF = 120 as Controller;
type Controller = Parameters<WorkletSynthesizer['controllerChange']>[1];

export class SpessaSampleSynth implements SampleSynth {
  private context: AudioContext | undefined;
  private synth: WorkletSynthesizer | undefined;
  private starting: Promise<void> | undefined;
  private volume = 0.8;
  private spare: number[] = [];
  /** Raised by `dispose()`, so a start that is still running knows it is no longer wanted. */
  private generation = 0;

  constructor(private readonly options: SpessaOptions) {}

  ready(): Promise<void> {
    this.starting ??= this.start();
    return this.starting;
  }

  private async start(): Promise<void> {
    const generation = this.generation;
    const context = new AudioContext();
    this.context = context;
    const stillWanted = (): void => {
      if (generation !== this.generation) throw new Error('The SoundFont player was released while it was starting');
    };
    await context.resume();
    stillWanted();
    await context.audioWorklet.addModule(this.options.workletUrl);
    stillWanted();
    const synth = new WorkletSynthesizer(context);
    synth.connect(context.destination);
    await synth.isReady;
    stillWanted();
    // Extra channels (after the sixteen of MIDI; none of them is a percussion channel) for the notes of the koma.
    const first = synth.midiChannels.length;
    for (let i = 0; i < SPARE_CHANNEL_COUNT; i++) synth.addNewChannel();
    const spare = Array.from({ length: SPARE_CHANNEL_COUNT }, (_, i) => first + i).filter((c) => c % 16 !== 9);
    const bank = await this.options.loadBank();
    stillWanted();
    await synth.soundBankManager.addSoundBank(bank, 'main');
    stillWanted();
    synth.setSystemParameter('gain', this.volume);
    this.synth = synth;
    this.spare = spare;
  }

  now(): number {
    return this.context?.currentTime ?? 0;
  }

  // The messages are sent without the library's `time` option: the engine hands them over when they are due, and a
  // message with a future time cannot be taken back by a stop (it would sound after Stop).
  programChange(channel: number, program: number): void {
    this.synth?.programChange(channel, program);
  }

  controlChange(channel: number, controller: number, value: number): void {
    this.synth?.controllerChange(channel, controller as Controller, value);
  }

  noteOn(channel: number, key: number, velocity: number): void {
    this.synth?.noteOn(channel, key, velocity);
  }

  noteOff(channel: number, key: number): void {
    this.synth?.noteOff(channel, key);
  }

  allSoundOff(): void {
    this.synth?.stopAll(true);
  }

  channelSoundOff(channel: number): void {
    this.synth?.controllerChange(channel, ALL_SOUND_OFF, 0);
  }

  spareChannels(): readonly number[] {
    return this.synth ? this.spare : [];
  }

  pitchBend(channel: number, cents: number): void {
    this.synth?.pitchWheel(channel, pitchWheelValue(cents));
  }

  setMasterVolume(volume: number): void {
    this.volume = volume;
    this.synth?.setSystemParameter('gain', volume);
  }

  /** Releases the audio. The synthesizer can be started again by the next `ready()`. */
  dispose(): void {
    this.generation++;
    this.starting = undefined;
    this.synth?.destroy();
    this.synth = undefined;
    this.spare = [];
    void this.context?.close();
    this.context = undefined;
  }
}

export interface SoundFontRenderOptions {
  /** Gives the bytes of the SoundFont file. */
  loadBank: () => Promise<ArrayBuffer>;
  sampleRate: number;
  /** Master gain, like the live one (0..1). */
  volume: number;
  /** Silence kept after the last note so releases are not cut. */
  tailSeconds: number;
}

/** A rendered file is scaled down when it would clip; it is never made louder. */
const PEAK_LIMIT = 0.98;
/** Frames rendered between two looks at the event queue of the browser, so the page stays alive. */
/** Largest block the synthesizer accepts (its default `maxBufferSize`). */
const MAX_BLOCK_FRAMES = 128;
const YIELD_EVERY_FRAMES = 44100 * 2;

/**
 * Renders notes with a SoundFont faster than real time (M13-4). The audio worklet of the library cannot be used for it
 * (Chromium ignores worklet messages in an offline context), so the synthesizer core of the same library renders in
 * blocks here, each message at its exact frame. Needs a browser for the yielding only, and a real SoundFont, so it is
 * not unit tested; the messages it sends are those of `handOverAll`.
 */
export async function renderTriggersOffline(
  triggers: ReadonlyArray<{ note: TriggerNote; atSeconds: number }>,
  totalSeconds: number,
  options: SoundFontRenderOptions
): Promise<{ channels: Float32Array[]; sampleRate: number }> {
  const { sampleRate } = options;
  const frames = Math.ceil((Math.max(0.1, totalSeconds) + options.tailSeconds) * sampleRate);
  const synth = new SpessaSynthProcessor(sampleRate, { eventsEnabled: false, effectsEnabled: true });
  try {
    await synth.ready;
    synth.soundBankManager.addSoundBank(SoundBankLoader.fromArrayBuffer(await options.loadBank()), 'main');
    await synth.ready;
    synth.setSystemParameter('gain', options.volume);
    // The same spare channels as the live synthesizer, for the notes of the koma.
    const firstSpare = synth.midiChannels.length;
    for (let i = 0; i < SPARE_CHANNEL_COUNT; i++) synth.createMIDIChannel();
    const spare = Array.from({ length: SPARE_CHANNEL_COUNT }, (_, i) => firstSpare + i).filter((c) => c % 16 !== 9);

    // Collect the messages with their frames (handOverAll gives them in time order).
    const messages: Array<{ frame: number; send: () => void }> = [];
    const add = (at: number, send: () => void): void => {
      messages.push({ frame: Math.max(0, Math.round(at * sampleRate)), send });
    };
    handOverAll(
      {
        ready: () => Promise.resolve(),
        now: () => 0,
        programChange: (channel, program, at) => add(at, () => synth.programChange(channel, program)),
        controlChange: (channel, controller, value, at) => add(at, () => synth.controllerChange(channel, controller as Controller, value)),
        noteOn: (channel, key, velocity, at) => add(at, () => synth.noteOn(channel, key, velocity)),
        noteOff: (channel, key, at) => add(at, () => synth.noteOff(channel, key)),
        allSoundOff: () => undefined,
        channelSoundOff: () => undefined,
        setMasterVolume: () => undefined,
        spareChannels: () => spare,
        pitchBend: (channel, cents, at) => add(at, () => synth.pitchWheel(channel, pitchWheelValue(cents))),
        dispose: () => undefined,
      },
      triggers
    );

    const left = new Float32Array(frames);
    const right = new Float32Array(frames);
    let position = 0;
    let next = 0;
    let sinceYield = 0;
    while (position < frames) {
      while (next < messages.length && messages[next].frame <= position) messages[next++].send();
      const until = next < messages.length ? Math.min(frames, messages[next].frame) : frames;
      const count = Math.min(until - position, MAX_BLOCK_FRAMES);
      synth.process(left, right, position, count);
      position += count;
      sinceYield += count;
      if (sinceYield >= YIELD_EVERY_FRAMES) {
        sinceYield = 0;
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }
    }

    const channels = [left, right];
    let peak = 0;
    for (const channel of channels) for (let i = 0; i < channel.length; i++) peak = Math.max(peak, Math.abs(channel[i]));
    if (peak > PEAK_LIMIT) {
      const scale = PEAK_LIMIT / peak;
      for (const channel of channels) for (let i = 0; i < channel.length; i++) channel[i] *= scale;
    }
    return { channels, sampleRate };
  } finally {
    synth.destroy();
  }
}
