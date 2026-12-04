// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The audio engine for sampled instruments (M13). It turns triggers into the messages of a sample synthesizer:
 * a program change when the instrument of a channel changes, the channel volume from the mixer, note on and note off
 * at their times. The synthesizer itself sits behind `SampleSynth`.
 *
 * Not done in M13: `detuneCents` (microtonal playback is M15) and percussion parts.
 */
import type { SampleSynth } from './sampleSynth';
import { TimedQueue } from './timedQueue';
import type { AudioEngine, TriggerNote } from './types';

/** General MIDI "Pizzicato Strings". */
export const PIZZICATO_PROGRAM = 45;
/** The channel General MIDI uses for percussion; the click of the metronome plays there. */
const PERCUSSION_CHANNEL = 9;
/** General MIDI percussion keys: High Wood Block and Low Wood Block. */
const CLICK_KEY_ACCENT = 76;
const CLICK_KEY = 77;
const CLICK_SECONDS = 0.06;
const CC_VOLUME = 7;
/** How often due events are handed to the synthesizer, in milliseconds. */
export const PUMP_INTERVAL_MS = 20;
/**
 * Events are handed over this long before their time, with the time, so the synthesizer starts them exactly on its own
 * clock even when the main thread is busy for a moment. What is handed over cannot be taken back (see `allSoundOff`).
 */
export const LOOKAHEAD_SECONDS = 0.06;

/** What the engine does at a time. The order of the cases is their priority at equal times. */
type Action =
  | { kind: 'noteOff'; channel: number; key: number }
  | { kind: 'volume'; channel: number; value: number }
  | { kind: 'program'; channel: number; program: number }
  | { kind: 'noteOn'; channel: number; key: number; velocity: number };

const PRIORITY: Record<Action['kind'], number> = { noteOff: 0, volume: 1, program: 2, noteOn: 3 };

export interface Pump {
  start(callback: () => void, intervalMs: number): unknown;
  stop(handle: unknown): void;
}

const timerPump: Pump = {
  start: (callback, intervalMs) => setInterval(callback, intervalMs),
  stop: (handle) => clearInterval(handle as ReturnType<typeof setInterval>),
};

const clampChannel = (c: number | undefined): number => (c === undefined || !Number.isInteger(c) || c < 0 || c > 15 ? 0 : c);

export class SoundFontEngine implements AudioEngine {
  private readonly queue = new TimedQueue<{ at: number; action: Action }>();
  private readonly programs = new Map<number, number>();
  private readonly volumes = new Map<number, number>();
  private handle: unknown;
  /** False from `dispose()` until the next `ready()`; triggers in between are ignored. */
  private active = true;

  constructor(
    private readonly synth: SampleSynth,
    private readonly pump: Pump = timerPump
  ) {}

  async ready(): Promise<void> {
    await this.synth.ready();
    this.active = true;
    if (this.handle === undefined) this.handle = this.pump.start(() => this.flush(), PUMP_INTERVAL_MS);
  }

  trigger(note: TriggerNote, atSeconds: number): void {
    if (!this.active) return;
    const channel = clampChannel(note.midiChannel);
    const key = Math.max(0, Math.min(127, Math.round(note.midi)));
    const velocity = Math.max(1, Math.min(127, Math.round(note.velocity * 127)));
    const program = note.style === 'plucked' ? PIZZICATO_PROGRAM : (note.program ?? 0);
    const volume = Math.max(0, Math.min(127, Math.round((note.gain ?? 1) * 127)));
    // The state of a channel is what the synthesizer will have after everything queued so far, so messages are only
    // sent when something changes.
    if (this.volumes.get(channel) !== volume) {
      this.volumes.set(channel, volume);
      this.add(atSeconds, { kind: 'volume', channel, value: volume });
    }
    if (this.programs.get(channel) !== program) {
      this.programs.set(channel, program);
      this.add(atSeconds, { kind: 'program', channel, program });
    }
    this.add(atSeconds, { kind: 'noteOn', channel, key, velocity });
    this.add(atSeconds + Math.max(0.01, note.durationSeconds), { kind: 'noteOff', channel, key });
  }

  click(accent: boolean, atSeconds: number): void {
    if (!this.active) return;
    const key = accent ? CLICK_KEY_ACCENT : CLICK_KEY;
    this.add(atSeconds, { kind: 'noteOn', channel: PERCUSSION_CHANNEL, key, velocity: accent ? 110 : 80 });
    this.add(atSeconds + CLICK_SECONDS, { kind: 'noteOff', channel: PERCUSSION_CHANNEL, key });
  }

  stopAll(): void {
    this.queue.clear();
    this.programs.clear();
    this.volumes.clear();
    if (this.active) this.synth.allSoundOff();
  }

  setVolume(v: number): void {
    this.synth.setMasterVolume(Math.max(0, Math.min(1, v)));
  }

  now(): number {
    return this.synth.now();
  }

  /**
   * Releases the synthesizer and the timer. The engine can be used again: the next `ready()` starts everything anew.
   * (The app disposes its player when it is rebuilt, for example by React in development, and uses it afterwards.)
   */
  dispose(): void {
    this.active = false;
    if (this.handle !== undefined) this.pump.stop(this.handle);
    this.handle = undefined;
    this.queue.clear();
    this.programs.clear();
    this.volumes.clear();
    this.synth.dispose();
  }

  /** Hands the synthesizer what falls due within the lookahead. Called by the timer; tests call it directly. */
  flush(): void {
    if (!this.active) return;
    for (const { at, action: a } of this.queue.takeDue(this.synth.now() + LOOKAHEAD_SECONDS)) {
      if (a.kind === 'noteOn') this.synth.noteOn(a.channel, a.key, a.velocity, at);
      else if (a.kind === 'noteOff') this.synth.noteOff(a.channel, a.key, at);
      else if (a.kind === 'volume') this.synth.controlChange(a.channel, CC_VOLUME, a.value, at);
      else this.synth.programChange(a.channel, a.program, at);
    }
  }

  private add(at: number, action: Action): void {
    this.queue.add(at, PRIORITY[action.kind], { at, action });
  }
}
