// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The real sample synthesizer (M13-2): spessasynth_lib (Apache-2.0) plays a SoundFont in an AudioWorklet. All calls of
 * the library are in this file, so a change of the library stays here. It needs a browser (AudioContext), so it is not
 * unit tested; the engine above it is (soundFontEngine.ts).
 */
import { WorkletSynthesizer } from 'spessasynth_lib';
import type { SampleSynth } from './sampleSynth';

interface SpessaOptions {
  /** Address of `spessasynth_processor.min.js`, the audio worklet of the library. */
  workletUrl: string;
  /** Gives the bytes of the SoundFont file; called once, when the synthesizer starts. */
  loadBank: () => Promise<ArrayBuffer>;
}

/** A stop that is sent again after this long, for what was handed over before the first stop but had not yet happened. */
const STOP_AGAIN_MS = 120;
type Controller = Parameters<WorkletSynthesizer['controllerChange']>[1];

export class SpessaSampleSynth implements SampleSynth {
  private context: AudioContext | undefined;
  private synth: WorkletSynthesizer | undefined;
  private starting: Promise<void> | undefined;
  private volume = 0.8;
  private stopTimer: ReturnType<typeof setTimeout> | undefined;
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
    const bank = await this.options.loadBank();
    stillWanted();
    await synth.soundBankManager.addSoundBank(bank, 'main');
    stillWanted();
    synth.setSystemParameter('gain', this.volume);
    this.synth = synth;
  }

  now(): number {
    return this.context?.currentTime ?? 0;
  }

  programChange(channel: number, program: number, atSeconds: number): void {
    this.synth?.programChange(channel, program, { time: atSeconds });
  }

  controlChange(channel: number, controller: number, value: number, atSeconds: number): void {
    this.synth?.controllerChange(channel, controller as Controller, value, { time: atSeconds });
  }

  noteOn(channel: number, key: number, velocity: number, atSeconds: number): void {
    this.synth?.noteOn(channel, key, velocity, { time: atSeconds });
  }

  noteOff(channel: number, key: number, atSeconds: number): void {
    this.synth?.noteOff(channel, key, { time: atSeconds });
  }

  allSoundOff(): void {
    this.synth?.stopAll(true);
    // The library keeps messages that were handed over with a future time; they cannot be taken back, so stop again once they have happened.
    if (this.stopTimer !== undefined) clearTimeout(this.stopTimer);
    this.stopTimer = setTimeout(() => this.synth?.stopAll(true), STOP_AGAIN_MS);
  }

  setMasterVolume(volume: number): void {
    this.volume = volume;
    this.synth?.setSystemParameter('gain', volume);
  }

  /** Releases the audio. The synthesizer can be started again by the next `ready()`. */
  dispose(): void {
    this.generation++;
    this.starting = undefined;
    if (this.stopTimer !== undefined) clearTimeout(this.stopTimer);
    this.synth?.destroy();
    this.synth = undefined;
    void this.context?.close();
    this.context = undefined;
  }
}
