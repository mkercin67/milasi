// SPDX-License-Identifier: GPL-3.0-or-later
import { Score } from '../core/model';
import { validateScore } from '../core/validate';
import { notesWithPedal } from './pedal';
import { buildSchedule } from './schedule';
import { EMPTY_MIXER, MixerState, gainFor, isAudible, timbreFamily } from './mixer';
import { MeterIndex, MeterLevels, NO_LEVELS, createMeterIndex, meterLevels } from './meters';
import { clickTimes, countInBar } from './metronome';
import { gmProgram } from './midiExport';
import { AudioEngine, ScheduledNote, ScheduleResult } from './types';

export type PlayerState = 'idle' | 'playing' | 'paused';

export interface PlaybackPosition {
  seconds: number;
  measureId: string;
  activeEventIds: string[];
}

export type PositionCallback = (pos: PlaybackPosition) => void;

const LOOKAHEAD_WINDOW_SECONDS = 1.0;
const SCHEDULER_INTERVAL_MS = 25;

/** Playback speed limits, as a factor of the written tempo (M11-4). */
export const MIN_SPEED = 0.25;
export const MAX_SPEED = 1.5;
/** A loop shorter than this (seconds on the schedule clock) is ignored. */
const MIN_LOOP_SECONDS = 0.05;

/** One thing the scheduler hands to the engine: a note, or a metronome click (no `note`). */
interface PlayItem {
  /** Seconds on the schedule clock. */
  t: number;
  note?: ScheduledNote;
  accent?: boolean;
}

/**
 * High-precision Score playback scheduler using lookahead scheduling window.
 */
export class Player {
  private _state: PlayerState = 'idle';
  private _scheduleDirty: boolean = true;
  private _schedule: ScheduleResult | null = null;
  private _playbackPosition: number = 0;
  private _nextNoteIndex: number = 0;
  private _lastEngineTime: number = 0;
  private _timerId: ReturnType<typeof setInterval> | null = null;
  private _positionListeners: Set<PositionCallback> = new Set();
  private _stopAtSeconds: number | null = null;
  private _mixer: MixerState = EMPTY_MIXER;
  /** Playback speed factor (M11-4): the clock runs at this rate; the schedule is never rebuilt for it. */
  private _speed: number = 1;
  private _loopOn: boolean = false;
  /** The range being repeated while a loop plays: schedule seconds. */
  private _loopRange: { start: number; end: number } | null = null;
  /** How many loop lengths the scheduler is ahead of the playhead (0 or 1). */
  private _loopOffset: number = 0;
  private _countInBars: number = 0;
  private _metronomeOn: boolean = false;
  private _metronomeLevel: number = 1;
  private _items: PlayItem[] | null = null;
  private _itemsSchedule: ScheduleResult | null = null;
  private _itemsMetronome: boolean = false;
  /** Schedule time (in the current loop pass) up to which items were handed to the engine. */
  private _scheduledUntil: number = 0;

  constructor(
    private _score: Score,
    private _engine: AudioEngine
  ) {
    this._scheduleDirty = true;
  }

  get state(): PlayerState {
    return this._state;
  }

  get mixer(): MixerState {
    return this._mixer;
  }

  /**
   * M7c-8: applies mute, solo and volume. Takes effect for notes not yet triggered; the schedule
   * (timing, cursor, total length) is never rebuilt or changed by the mixer.
   */
  setMixer(mixer: MixerState): void {
    const before = this._mixer;
    this._mixer = mixer;
    // While playing, the notes that wait in the engine were chosen with the old mixer: have them chosen again now, and
    // silence the parts that are no longer heard, so mute and solo are heard at once and not after the lookahead.
    const heard = (m: MixerState, id: string): boolean => isAudible(m, id) && gainFor(m, id) > 0;
    const silenced = this._score.parts.filter((p) => heard(before, p.id) && !heard(mixer, p.id)).map((p) => p.midiChannel);
    this._handOutAgain(silenced);
  }

  /**
   * While playing: drops what waits in the engine and hands it out again with the current mixer and score, and silences
   * the given channels. Does nothing when the engine cannot do it, or in a loop or a count-in (their positions are not
   * a plain place in the schedule); the change is then heard from the notes handed out afterwards.
   */
  private _handOutAgain(silenced: readonly number[]): void {
    if (this._state !== 'playing' || this._loopRange || this._playbackPosition < 0 || !this._engine.mixerChanged) return;
    const now = this._engine.now();
    this._playbackPosition += Math.max(0, now - this._lastEngineTime) * this._speed;
    this._lastEngineTime = now;
    if (!this._engine.mixerChanged(silenced)) return;
    this._nextNoteIndex = this._firstItemAt(this._playItems(), this._playbackPosition);
    this.tick();
  }

  get speed(): number {
    return this._speed;
  }

  /** Speed as a factor of the written tempo, 0.25..1.5. Takes effect from the next tick. */
  setSpeed(factor: number): void {
    this._speed = Math.max(MIN_SPEED, Math.min(MAX_SPEED, factor));
  }

  get loop(): boolean {
    return this._loopOn;
  }

  /** Repeat the range that is played (the whole piece, or the range given to playRange) until stopped. Read at play(). */
  setLoop(on: boolean): void {
    this._loopOn = on;
  }

  get countIn(): number {
    return this._countInBars;
  }

  /** Bars of clicks before the music starts (0 = none, 1 = one bar). Read at play(). */
  setCountIn(bars: number): void {
    this._countInBars = bars > 0 ? 1 : 0;
  }

  get metronome(): boolean {
    return this._metronomeOn;
  }

  /** Clicks on every beat during playback; may be switched while playing. */
  setMetronome(on: boolean): void {
    this._metronomeOn = on;
  }

  get metronomeLevel(): number {
    return this._metronomeLevel;
  }

  /** Loudness of the metronome and count-in clicks, 0..1 (M13-3c); read for each click, so it may change while playing. */
  setMetronomeLevel(level: number): void {
    this._metronomeLevel = Number.isFinite(level) ? Math.max(0, Math.min(1, level)) : 1;
  }

  private _meterIndex: { schedule: ScheduleResult; index: MeterIndex } | null = null;

  /**
   * Levels of the parts at this moment, for the meters of the mixer panel (M13-3c). All zero unless playing music (not
   * paused, not in the count-in). Follows the engine clock between two ticks, so the meters move smoothly.
   */
  levelsNow(): MeterLevels {
    if (this._state !== 'playing' || this._playbackPosition < 0) return NO_LEVELS;
    const schedule = this.schedule;
    if (this._meterIndex?.schedule !== schedule) this._meterIndex = { schedule, index: createMeterIndex(schedule.notes) };
    const elapsed = Math.max(0, this._engine.now() - this._lastEngineTime) * this._speed;
    return meterLevels(this._meterIndex.index, this._playbackPosition + elapsed, this._mixer);
  }

  get position(): PlaybackPosition {
    return this._calculatePosition();
  }

  private _frameRebuildPending = false;

  get schedule(): ScheduleResult {
    if (this._scheduleDirty || !this._schedule) {
      this._schedule = buildSchedule(this._score);
      this._scheduleDirty = false;
    }
    return this._schedule;
  }

  setScore(score: Score, options?: { live?: boolean }): void {
    const before = this._score;
    if (this._state === 'playing' && onlyPanChanged(before, score)) {
      // A pan change does not touch the music: playback goes on and the change is heard at once.
      this._score = score;
      this._handOutAgain([]);
      return;
    }
    this._score = score;
    this._scheduleDirty = true;
    this._schedule = null;

    if (!options?.live && this._state !== 'idle') {
      this.stop();
      return;
    }

    if (this._state === 'playing') {
      if (!this._frameRebuildPending) {
        this._frameRebuildPending = true;
        const scheduleRebuild = () => {
          if (this._state === 'playing' && this._scheduleDirty) {
            this._schedule = buildSchedule(this._score);
            this._scheduleDirty = false;
          }
          this._frameRebuildPending = false;
        };

        if (typeof requestAnimationFrame !== 'undefined') {
          requestAnimationFrame(scheduleRebuild);
        } else {
          setTimeout(scheduleRebuild, 16);
        }
      }
    }
  }

  onPosition(cb: PositionCallback): () => void {
    this._positionListeners.add(cb);
    return () => {
      this._positionListeners.delete(cb);
    };
  }

  async play(fromEventId?: string, stopAtSeconds?: number): Promise<void> {
    if (this._state === 'playing') {
      return;
    }
    if (this._state === 'paused') {
      this.resume();
      return;
    }

    validateScore(this._score);
    await this._engine.ready();
    this._schedule = buildSchedule(this._score, { fromEventId });
    this._scheduleDirty = false;
    this._stopAtSeconds = stopAtSeconds !== undefined ? stopAtSeconds : null;
    this._playbackPosition = 0;
    this._nextNoteIndex = 0;
    this._loopOffset = 0;
    this._scheduledUntil = 0;
    this._items = null;
    this._loopRange = null;
    if (this._loopOn) {
      const end = this._stopAtSeconds ?? this._schedule.totalSeconds;
      if (end >= MIN_LOOP_SECONDS) {
        this._loopRange = { start: 0, end };
        this._stopAtSeconds = null; // the loop replaces the stop
      }
    }
    this._lastEngineTime = this._engine.now();
    if (this._countInBars > 0) {
      // One bar of clicks first: the playhead starts that many schedule seconds before the music.
      const bar = countInBar(this._score, this._schedule);
      for (let i = 0; i < bar.beats; i++) {
        this._engine.click(i === 0, this._lastEngineTime + (i * bar.beatSeconds) / this._speed, this._metronomeLevel);
      }
      this._playbackPosition = -bar.beats * bar.beatSeconds;
    }
    this._state = 'playing';

    this._startTimer();
    this.tick();
  }

  async playRange(fromEventId: string, toEventId: string): Promise<void> {
    await this._engine.ready();
    const tempSched = buildSchedule(this._score, { fromEventId });
    const toTime = tempSched.eventTimes.get(toEventId);
    const stopAt = toTime ? toTime.endSeconds : undefined;
    await this.play(fromEventId, stopAt);
  }

  pause(): void {
    if (this._state !== 'playing') {
      return;
    }
    const now = this._engine.now();
    this._playbackPosition += Math.max(0, now - this._lastEngineTime) * this._speed;
    this._lastEngineTime = now;
    this._state = 'paused';
    this._stopTimer();
    this._engine.stopAll();
    this._notifyPosition();
  }

  resume(): void {
    if (this._state !== 'paused') {
      return;
    }
    this._lastEngineTime = this._engine.now();
    this._state = 'playing';
    this._startTimer();
    this.tick();
  }

  stop(): void {
    this._state = 'idle';
    this._stopTimer();
    this._engine.stopAll();
    this._playbackPosition = 0;
    this._nextNoteIndex = 0;
    this._loopOffset = 0;
    this._scheduledUntil = 0;
    this._notifyPosition();
  }

  /** Notes and (with the metronome on) clicks in time order. Rebuilt when the schedule or the metronome changes. */
  private _playItems(): PlayItem[] {
    const sched = this.schedule;
    if (this._items && this._itemsSchedule === sched && this._itemsMetronome === this._metronomeOn) {
      return this._items;
    }
    const items: PlayItem[] = notesWithPedal(sched).map((note) => ({ t: note.startSeconds, note }));
    if (this._metronomeOn) {
      for (const click of clickTimes(this._score, sched)) items.push({ t: click.t, accent: click.accent });
      items.sort((a, b) => a.t - b.t);
    }
    const metronomeChanged = this._items !== null && this._itemsMetronome !== this._metronomeOn;
    this._items = items;
    this._itemsSchedule = sched;
    this._itemsMetronome = this._metronomeOn;
    // Indexes of the old list mean nothing in the new one when clicks came or went: go on from what was already handed out.
    if (metronomeChanged) this._nextNoteIndex = this._firstItemAt(items, this._scheduledUntil);
    return items;
  }

  private _firstItemAt(items: PlayItem[], t: number): number {
    const index = items.findIndex((item) => item.t >= t - 1e-6);
    return index < 0 ? items.length : index;
  }

  tick(): void {
    if (this._state !== 'playing') {
      return;
    }

    const now = this._engine.now();
    const dt = Math.max(0, now - this._lastEngineTime);
    this._lastEngineTime = now;
    this._playbackPosition += dt * this._speed;

    const loop = this._loopRange;
    const loopLength = loop ? loop.end - loop.start : 0;
    const items = this._playItems();

    // The playhead reached the end of the loop: jump back. The scheduler is normally one pass ahead already.
    if (loop && this._playbackPosition >= loop.end - 1e-6) {
      this._playbackPosition -= loopLength;
      if (this._loopOffset > 0) this._loopOffset -= 1;
      else this._nextNoteIndex = this._firstItemAt(items, loop.start);
    }

    const windowEnd = this._playbackPosition + LOOKAHEAD_WINDOW_SECONDS * this._speed;

    for (;;) {
      const item = items[this._nextNoteIndex];
      if (loop && (!item || item.t >= loop.end - 1e-6)) {
        // End of this pass: start scheduling the next one as soon as the window reaches the loop end.
        if (loop.end + this._loopOffset * loopLength <= windowEnd + 1e-6) {
          this._loopOffset += 1;
          this._nextNoteIndex = this._firstItemAt(items, loop.start);
          continue;
        }
        break;
      }
      if (!item) break;
      const itemTime = item.t + this._loopOffset * loopLength;
      if (itemTime > windowEnd + 1e-6) break;

      const atSeconds = Math.max(now, now + (itemTime - this._playbackPosition) / this._speed);
      const note = item.note;
      if (!note) {
        this._engine.click(item.accent === true, atSeconds, this._metronomeLevel);
      } else if (isAudible(this._mixer, note.partId) && gainFor(this._mixer, note.partId) > 0) {
        const part = this._score.parts.find((p) => p.id === note.partId);
        this._engine.trigger(
          {
            midi: note.midi,
            detuneCents: note.detuneCents,
            velocity: note.velocity,
            durationSeconds: note.durationSeconds / this._speed,
            midiChannel: note.midiChannel,
            gain: gainFor(this._mixer, note.partId),
            timbre: timbreFamily(part?.instrument ?? 'default'),
            ...(part ? { program: gmProgram(part) } : {}),
            ...(part?.pan ? { pan: part.pan } : {}),
            ...(note.style ? { style: note.style } : {}),
          },
          atSeconds
        );
      }
      this._nextNoteIndex++;
    }
    this._scheduledUntil = windowEnd - this._loopOffset * loopLength;

    this._notifyPosition();

    // A loop plays until stop(); otherwise check the range limit and the end of the score
    if (loop) return;

    // Check if range playback has reached stop limit
    if (this._stopAtSeconds !== null && this._playbackPosition >= this._stopAtSeconds - 1e-4) {
      this.stop();
      return;
    }

    // Check if score playback has finished
    if (this._nextNoteIndex >= items.length && this._playbackPosition >= this.schedule.totalSeconds) {
      this.stop();
    }
  }

  dispose(): void {
    this.stop();
    this._positionListeners.clear();
    this._engine.dispose();
  }

  private _startTimer(): void {
    if (this._timerId === null) {
      this._timerId = setInterval(() => {
        this.tick();
      }, SCHEDULER_INTERVAL_MS);
    }
  }

  private _stopTimer(): void {
    if (this._timerId !== null) {
      clearInterval(this._timerId);
      this._timerId = null;
    }
  }

  private _calculatePosition(): PlaybackPosition {
    let measureId = this._score.measures[0]?.id ?? '';
    const sched = this.schedule;
    for (const ms of sched.measureStarts) {
      if (ms.startSeconds <= this._playbackPosition + 1e-6) {
        measureId = ms.measureId;
      } else {
        break;
      }
    }

    const activeEventIds: string[] = [];
    if (sched.eventRanges && sched.eventRanges.size > 0) {
      for (const [eventId, ranges] of sched.eventRanges.entries()) {
        for (const time of ranges) {
          if (
            this._playbackPosition >= time.startSeconds - 1e-6 &&
            this._playbackPosition < time.endSeconds - 1e-6
          ) {
            activeEventIds.push(eventId);
            break;
          }
        }
      }
    } else {
      for (const [eventId, time] of sched.eventTimes.entries()) {
        if (
          this._playbackPosition >= time.startSeconds - 1e-6 &&
          this._playbackPosition < time.endSeconds - 1e-6
        ) {
          activeEventIds.push(eventId);
        }
      }
    }

    return {
      seconds: Math.max(0, this._playbackPosition), // negative while the count-in clicks
      measureId,
      activeEventIds,
    };
  }

  private _notifyPosition(customPos?: PlaybackPosition): void {
    const pos = customPos ?? this._calculatePosition();
    for (const listener of this._positionListeners) {
      try {
        listener(pos);
      } catch {
        // Ignore listener errors
      }
    }
  }
}

/** True when the two scores differ only in the pan of some parts (and at least one pan differs). */
export function onlyPanChanged(before: Score, after: Score): boolean {
  if (before === after || before.parts.length !== after.parts.length) return false;
  for (const key of Object.keys(after) as Array<keyof Score>) {
    if (key !== 'parts' && before[key] !== after[key]) return false;
  }
  let panChanged = false;
  for (let i = 0; i < after.parts.length; i++) {
    const a = before.parts[i];
    const b = after.parts[i];
    if (a === b) continue;
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    keys.delete('pan');
    for (const key of keys) {
      if ((a as unknown as Record<string, unknown>)[key] !== (b as unknown as Record<string, unknown>)[key]) return false;
    }
    if (a.pan !== b.pan) panChanged = true;
  }
  return panChanged;
}
