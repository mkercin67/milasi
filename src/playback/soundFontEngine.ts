// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The audio engine for sampled instruments (M13). It turns triggers into the messages of a sample synthesizer:
 * a program change when the instrument of a channel changes, the channel volume from the mixer, note on and note off
 * at their times. The synthesizer itself sits behind `SampleSynth`.
 *
 * Notes with a pitch off the equal-tempered one (`detuneCents`, the Turkish koma, M15-3) sound on a spare channel of the
 * synthesizer with a pitch bend of its own, because the bend of a MIDI channel is one for all its notes. Not done: percussion parts.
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
/** A detune smaller than this (cents) is not heard and is not played as a bend. */
const MIN_DETUNE_CENTS = 2;
/** A spare channel is kept this long after its note ends, for the release of the sound. */
const SPARE_RELEASE_SECONDS = 1;
const CC_VOLUME = 7;
const CC_PAN = 10;
/** MIDI pan value of the centre; -1 is 1 and 1 is 127. */
const PAN_CENTRE = 64;
const panValue = (pan: number | undefined): number =>
  pan === undefined || !Number.isFinite(pan) ? PAN_CENTRE : Math.max(1, Math.min(127, Math.round(PAN_CENTRE + Math.max(-1, Math.min(1, pan)) * 63)));
/** How often due events are handed to the synthesizer, in milliseconds. */
export const PUMP_INTERVAL_MS = 5;
/**
 * Events are handed over when their time has come, at most this much (half a pump interval) early. They are not handed
 * over further ahead because the synthesizer library keeps a message with a future time and cannot cancel it: a stop
 * would leave notes that start afterwards (measured in M13-3b: a note began 0.25 to 0.4 s after Stop). So the engine
 * keeps the events itself (the queue) and a stop only has to clear that queue and silence the synthesizer.
 */
export const LOOKAHEAD_SECONDS = 0.0025;

/** What the engine does at a time. The order of the cases is their priority at equal times. */
type Action =
  | { kind: 'noteOff'; channel: number; key: number }
  | { kind: 'volume'; channel: number; value: number }
  | { kind: 'pan'; channel: number; value: number }
  | { kind: 'program'; channel: number; program: number }
  | { kind: 'bend'; channel: number; cents: number }
  | { kind: 'noteOn'; channel: number; key: number; velocity: number };

const PRIORITY: Record<Action['kind'], number> = { noteOff: 0, volume: 1, pan: 2, program: 3, bend: 4, noteOn: 5 };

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
  /** Pan of each channel after everything queued so far; a channel not in it is at the centre (a fresh synthesizer). */
  private pans = new Map<number, number>();
  /** Pan the synthesizer really has (what was handed over): a stop or a mixer change drops the queue, not this. */
  private readonly panSent = new Map<number, number>();
  /** The times (start, end) each spare channel is taken by a note, with the channel the note belongs to. */
  private readonly spareUse = new Map<number, Array<{ from: number; to: number; owner: number }>>();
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
    const base = clampChannel(note.midiChannel);
    let channel = base;
    let midi = Math.round(note.midi);
    let bend = 0;
    const detune = note.detuneCents ?? 0;
    if (Math.abs(detune) >= MIN_DETUNE_CENTS) {
      // The nearest key keeps the bend small: 0..50 cents up from the key, 51..99 cents down from the next one.
      midi = note.midi + (detune > 50 ? 1 : 0);
      const end = atSeconds + Math.max(0.01, note.durationSeconds);
      const spare = this.takeSpare(base, atSeconds, end);
      if (spare !== undefined) {
        channel = spare;
        bend = detune > 50 ? detune - 100 : detune;
      }
    }
    const key = Math.max(0, Math.min(127, midi));
    const velocity = Math.max(1, Math.min(127, Math.round(note.velocity * 127)));
    const program = note.style === 'plucked' ? PIZZICATO_PROGRAM : (note.program ?? 0);
    const volume = Math.max(0, Math.min(127, Math.round((note.gain ?? 1) * 127)));
    // The state of a channel is what the synthesizer will have after everything queued so far, so messages are only
    // sent when something changes.
    if (this.volumes.get(channel) !== volume) {
      this.volumes.set(channel, volume);
      this.add(atSeconds, { kind: 'volume', channel, value: volume });
    }
    const pan = panValue(note.pan);
    if ((this.pans.get(channel) ?? PAN_CENTRE) !== pan) {
      this.pans.set(channel, pan);
      this.add(atSeconds, { kind: 'pan', channel, value: pan });
    }
    if (this.programs.get(channel) !== program) {
      this.programs.set(channel, program);
      this.add(atSeconds, { kind: 'program', channel, program });
    }
    if (channel !== base) this.add(atSeconds, { kind: 'bend', channel, cents: bend });
    this.add(atSeconds, { kind: 'noteOn', channel, key, velocity });
    this.add(atSeconds + Math.max(0.01, note.durationSeconds), { kind: 'noteOff', channel, key });
  }

  /** A spare channel that is free from `from` to `to` (plus the release), marked as taken; undefined when none is. */
  private takeSpare(owner: number, from: number, to: number): number | undefined {
    const wanted = this.synth.spareChannels?.() ?? [];
    const until = to + SPARE_RELEASE_SECONDS;
    for (const channel of wanted) {
      const uses = this.spareUse.get(channel) ?? [];
      if (uses.some((u) => u.from < until && from < u.to)) continue;
      uses.push({ from, to: until, owner });
      this.spareUse.set(channel, uses);
      return channel;
    }
    return undefined;
  }

  click(accent: boolean, atSeconds: number, level: number = 1): void {
    if (!this.active || level <= 0) return;
    const key = accent ? CLICK_KEY_ACCENT : CLICK_KEY;
    const velocity = Math.max(1, Math.round((accent ? 110 : 80) * Math.min(1, level)));
    this.add(atSeconds, { kind: 'noteOn', channel: PERCUSSION_CHANNEL, key, velocity });
    this.add(atSeconds + CLICK_SECONDS, { kind: 'noteOff', channel: PERCUSSION_CHANNEL, key });
  }

  stopAll(): void {
    this.queue.clear();
    this.spareUse.clear();
    this.programs.clear();
    this.volumes.clear();
    this.pans = new Map(this.panSent);
    if (this.active) this.synth.allSoundOff();
  }

  /** The mixer changed while playing (see `AudioEngine.mixerChanged`). */
  mixerChanged(silenceChannels: readonly number[]): boolean {
    if (!this.active) return false;
    const now = this.synth.now();
    const silenced = new Set(silenceChannels.map(clampChannel));
    // The spare channels of a silenced part are silenced with it. The notes still waiting are dropped below, so their
    // channels are free again; the notes that already sound keep theirs until they end.
    for (const [spare, uses] of this.spareUse) {
      if (uses.some((u) => silenced.has(u.owner))) silenced.add(spare);
      const sounding = silenced.has(spare) ? [] : uses.filter((u) => u.from <= now);
      if (sounding.length > 0) this.spareUse.set(spare, sounding);
      else this.spareUse.delete(spare);
    }
    // What is waiting is handed out again by the player; the ends of notes that already sound stay, so they do not hang.
    this.queue.removeWhere(({ at, action }) => (at > now && action.kind !== 'noteOff') || ('channel' in action && silenced.has(action.channel)));
    // The synthesizer no longer has what was queued for the channels, so program and volume are sent again with the next note.
    this.programs.clear();
    this.volumes.clear();
    this.pans = new Map(this.panSent);
    for (const channel of silenced) this.synth.channelSoundOff(channel);
    return true;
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
    this.spareUse.clear();
    this.programs.clear();
    this.volumes.clear();
    this.pans.clear();
    this.panSent.clear();
    this.synth.dispose();
  }

  /** Hands the synthesizer what falls due within the lookahead. Called by the timer; tests call it directly. */
  flush(): void {
    if (!this.active) return;
    for (const { at, action: a } of this.queue.takeDue(this.synth.now() + LOOKAHEAD_SECONDS)) {
      if (a.kind === 'noteOn') this.synth.noteOn(a.channel, a.key, a.velocity, at);
      else if (a.kind === 'noteOff') this.synth.noteOff(a.channel, a.key, at);
      else if (a.kind === 'volume') this.synth.controlChange(a.channel, CC_VOLUME, a.value, at);
      else if (a.kind === 'pan') {
        this.panSent.set(a.channel, a.value);
        this.synth.controlChange(a.channel, CC_PAN, a.value, at);
      }
      else if (a.kind === 'bend') this.synth.pitchBend?.(a.channel, a.cents, at);
      else this.synth.programChange(a.channel, a.program, at);
    }
  }

  private add(at: number, action: Action): void {
    this.queue.add(at, PRIORITY[action.kind], { at, action });
  }
}

/**
 * Hands every trigger to a synthesizer at once, each message with its own time, in the order the live engine would send
 * them (program and volume before a note, the end of a note before the start of the next at the same time). For a
 * synthesizer that keeps what it is given until its time (the offline renderer of the WAV export); nothing is cancelled
 * there, so the live engine's reason for handing events over late does not apply.
 */
export function handOverAll(synth: SampleSynth, triggers: ReadonlyArray<{ note: TriggerNote; atSeconds: number }>): void {
  const everything: SampleSynth = {
    ready: () => synth.ready(),
    now: () => Number.POSITIVE_INFINITY,
    programChange: (c, p, at) => synth.programChange(c, p, at),
    controlChange: (c, cc, v, at) => synth.controlChange(c, cc, v, at),
    noteOn: (c, k, v, at) => synth.noteOn(c, k, v, at),
    noteOff: (c, k, at) => synth.noteOff(c, k, at),
    allSoundOff: () => synth.allSoundOff(),
    channelSoundOff: (c) => synth.channelSoundOff(c),
    setMasterVolume: (v) => synth.setMasterVolume(v),
    ...(synth.spareChannels ? { spareChannels: () => synth.spareChannels?.() ?? [] } : {}),
    ...(synth.pitchBend ? { pitchBend: (c: number, cents: number, at: number) => synth.pitchBend?.(c, cents, at) } : {}),
    dispose: () => synth.dispose(),
  };
  const engine = new SoundFontEngine(everything, { start: () => 0, stop: () => undefined });
  // The engine tracks the state of a channel in the order it is given notes, so they must come in time order.
  const ordered = [...triggers].sort((a, b) => a.atSeconds - b.atSeconds);
  for (const { note, atSeconds } of ordered) engine.trigger(note, atSeconds);
  engine.flush();
}
