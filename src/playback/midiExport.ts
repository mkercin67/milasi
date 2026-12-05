// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * MIDI export (M9-9): a Standard MIDI File, format 1, 960 ticks per quarter. The notes come from the playback schedule
 * (repeats played out, ties joined, dynamics as velocity); seconds are turned back into ticks through the measures and
 * their tempo. See docs/design/m9-musicxml.md section 14.
 */
import type { MeasureDef, Score } from '../core/model';
import { gmProgram } from '../core/partSound';
import { measureTicks, PPQ } from '../core/time';
import { pitchWheelValue } from './sampleSynth';
import { buildSchedule } from './schedule';

const DEFAULT_TEMPO = { bpm: 120, beatUnit: 1 };
/** A detune smaller than this (cents) is not written as a pitch bend. */
const MIN_DETUNE_CENTS = 2;

export { autoProgram, gmProgram } from '../core/partSound';

interface Ev {
  tick: number;
  order: number;
  bytes: number[];
}

const vlq = (n: number): number[] => {
  let v = Math.max(0, Math.round(n));
  const out = [v & 0x7f];
  while ((v >>= 7) > 0) out.unshift((v & 0x7f) | 0x80);
  return out;
};
const u32 = (n: number): number[] => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const u16 = (n: number): number[] => [(n >>> 8) & 255, n & 255];
const text = (s: string): number[] => [...new TextEncoder().encode(s)];

function track(events: Ev[], endTick: number): number[] {
  const sorted = [...events].sort((a, b) => a.tick - b.tick || a.order - b.order);
  const body: number[] = [];
  let last = 0;
  for (const e of sorted) {
    body.push(...vlq(e.tick - last), ...e.bytes);
    last = e.tick;
  }
  body.push(...vlq(Math.max(0, endTick - last)), 0xff, 0x2f, 0x00);
  return [...text('MTrk'), ...u32(body.length), ...body];
}

const nameEvent = (s: string): Ev => {
  const t = text(s);
  return { tick: 0, order: 0, bytes: [0xff, 0x03, ...vlq(t.length), ...t] };
};

/** Writes the score as a Standard MIDI File. */
export function exportMidi(score: Score): Uint8Array {
  const sched = buildSchedule(score);
  // base tempo per measure, carried forward like the playback does
  const baseTempos: Array<{ bpm: number; beatUnit: number }> = [];
  let scan = DEFAULT_TEMPO;
  for (const m of score.measures) {
    if (m.tempo) scan = { bpm: m.tempo.bpm, beatUnit: m.tempo.beatUnit ?? 1 };
    baseTempos.push(scan);
  }
  const indexById = new Map<string, number>();
  score.measures.forEach((m, i) => { if (!indexById.has(m.id)) indexById.set(m.id, i); });

  // the played sequence: start seconds, start tick and seconds per tick of every measure
  interface Seg { start: number; tick: number; spt: number; def: MeasureDef }
  const segs: Seg[] = [];
  let tick = 0;
  for (const ms of sched.measureStarts) {
    const i = indexById.get(ms.measureId) ?? 0;
    const def = score.measures[i];
    const t = baseTempos[i] ?? DEFAULT_TEMPO;
    segs.push({ start: ms.startSeconds, tick, spt: 60 / (t.bpm * t.beatUnit * PPQ), def });
    tick += def.actualTicks ?? measureTicks(def.timeSig);
  }
  const totalTicks = tick;
  const toTick = (sec: number): number => {
    let lo = 0;
    let hi = segs.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (segs[mid].start <= sec + 1e-9) lo = mid;
      else hi = mid - 1;
    }
    const s = segs[lo];
    if (!s) return 0;
    return Math.max(0, Math.round(s.tick + (sec - s.start) / s.spt));
  };

  // track 0: title, tempo, metre, key
  const meta: Ev[] = [nameEvent(score.meta.title)];
  let prevTempo = '';
  let prevTime = '';
  let prevKey = Number.NaN;
  for (const s of segs) {
    const idx = indexById.get(s.def.id) ?? 0;
    const t = baseTempos[idx] ?? DEFAULT_TEMPO;
    const micro = Math.max(1, Math.min(0xffffff, Math.round(60_000_000 / (t.bpm * t.beatUnit))));
    const tempoKey = String(micro);
    if (tempoKey !== prevTempo) {
      meta.push({ tick: s.tick, order: 1, bytes: [0xff, 0x51, 0x03, (micro >> 16) & 255, (micro >> 8) & 255, micro & 255] });
      prevTempo = tempoKey;
    }
    const timeKey = `${s.def.timeSig.num}/${s.def.timeSig.den}`;
    if (timeKey !== prevTime) {
      const dd = Math.round(Math.log2(s.def.timeSig.den));
      meta.push({ tick: s.tick, order: 2, bytes: [0xff, 0x58, 0x04, s.def.timeSig.num & 255, dd, 24, 8] });
      prevTime = timeKey;
    }
    if (s.def.keySig !== prevKey) {
      meta.push({ tick: s.tick, order: 3, bytes: [0xff, 0x59, 0x02, s.def.keySig & 255, 0] });
      prevKey = s.def.keySig;
    }
  }

  const tracks: number[][] = [track(meta, totalTicks)];
  for (const part of score.parts) {
    const evs: Ev[] = [nameEvent(part.name)];
    // a single-sound percussion part (M15-9) is always on the percussion channel
    const partChannel = part.drumKey !== undefined ? 9 : part.midiChannel;
    if (partChannel !== 9) evs.push({ tick: 0, order: 1, bytes: [0xc0 | partChannel, gmProgram(part)] });
    let end = 0;
    for (const n of sched.notes) {
      if (n.partId !== part.id) continue;
      const on = toTick(n.startSeconds);
      const off = Math.max(on + 1, toTick(n.startSeconds + n.durationSeconds));
      const ch = partChannel & 15;
      // A note off the equal-tempered pitch (the Turkish koma, M15-3) sounds on the nearest key with a pitch bend of
      // the part's channel (the default range of two semitones), which is set before the note and reset after it.
      // Notes of one part that sound together share the bend of the channel, so a chord of koma notes is approximate.
      const detune = n.detuneCents ?? 0;
      const bent = Math.abs(detune) >= MIN_DETUNE_CENTS;
      const key = Math.max(0, Math.min(127, Math.round(n.midi) + (bent && detune > 50 ? 1 : 0)));
      const vel = Math.max(1, Math.min(127, Math.round(n.velocity * 127)));
      if (bent) {
        const wheel = pitchWheelValue(detune > 50 ? detune - 100 : detune);
        evs.push({ tick: on, order: 4.5, bytes: [0xe0 | ch, wheel & 127, wheel >> 7] });
        evs.push({ tick: off, order: 4.2, bytes: [0xe0 | ch, 0, 64] });
      }
      evs.push({ tick: on, order: 5, bytes: [0x90 | ch, key, vel] });
      evs.push({ tick: off, order: 4, bytes: [0x80 | ch, key, 0] });
      end = Math.max(end, off);
    }
    // Piano pedal (M14-4): controller 64, 127 down and 0 up; at a change the up comes before the next down.
    for (const p of sched.pedals ?? []) {
      if (p.partId !== part.id) continue;
      const ch = partChannel & 15;
      const down = toTick(p.downSeconds);
      const up = Math.max(down + 1, toTick(p.upSeconds));
      evs.push({ tick: down, order: 6, bytes: [0xb0 | ch, 64, 127] });
      evs.push({ tick: up, order: 3, bytes: [0xb0 | ch, 64, 0] });
      end = Math.max(end, up);
    }
    tracks.push(track(evs, Math.max(end, totalTicks)));
  }
  return new Uint8Array([...text('MThd'), ...u32(6), ...u16(1), ...u16(tracks.length), ...u16(PPQ), ...tracks.flat()]);
}
