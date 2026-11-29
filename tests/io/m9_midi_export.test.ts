// SPDX-License-Identifier: GPL-3.0-or-later
// M9-9: MIDI export, checked with a small reader of Standard MIDI Files.
import { describe, expect, it } from 'vitest';
import type { Score } from '../../src/core/model';
import { importAbc } from '../../src/io/abc/import';
import { exportMidi, gmProgram } from '../../src/playback/midiExport';
import { buildSchedule } from '../../src/playback/schedule';
import { buildBreidenbachMeditationMm13to21 } from '../fixtures/breidenbachMeditationMm13to21';
import { buildHoffstetterSerenadeMm0to8 } from '../fixtures/hoffstetterSerenadeMm0to8';
import { buildK545Mm1to7 } from '../fixtures/mozartK545Mm1to7';
import { buildSchubertD547Mm1to5 } from '../fixtures/schubertD547Mm1to5';

interface Ev {
  tick: number;
  kind: 'on' | 'off' | 'meta' | 'program' | 'other';
  ch?: number;
  a?: number;
  b?: number;
  meta?: number;
  data?: number[];
}
interface Midi {
  format: number;
  division: number;
  tracks: Ev[][];
}

function parse(bytes: Uint8Array): Midi {
  let p = 0;
  const str = (n: number): string => String.fromCharCode(...bytes.slice(p, (p += n)));
  const u32 = (): number => ((bytes[p++] << 24) | (bytes[p++] << 16) | (bytes[p++] << 8) | bytes[p++]) >>> 0;
  const u16 = (): number => (bytes[p++] << 8) | bytes[p++];
  if (str(4) !== 'MThd' || u32() !== 6) throw new Error('bad header');
  const format = u16();
  const count = u16();
  const division = u16();
  const tracks: Ev[][] = [];
  for (let t = 0; t < count; t++) {
    if (str(4) !== 'MTrk') throw new Error('bad track');
    const len = u32();
    const end = p + len;
    const evs: Ev[] = [];
    let tick = 0;
    let running = 0;
    while (p < end) {
      let delta = 0;
      let b: number;
      do {
        b = bytes[p++];
        delta = (delta << 7) | (b & 0x7f);
      } while (b & 0x80);
      tick += delta;
      let status = bytes[p];
      if (status & 0x80) p++;
      else status = running;
      if (status === 0xff) {
        const type = bytes[p++];
        let l = 0;
        do {
          b = bytes[p++];
          l = (l << 7) | (b & 0x7f);
        } while (b & 0x80);
        evs.push({ tick, kind: 'meta', meta: type, data: [...bytes.slice(p, p + l)] });
        p += l;
      } else {
        running = status;
        const hi = status & 0xf0;
        const ch = status & 15;
        if (hi === 0xc0 || hi === 0xd0) evs.push({ tick, kind: hi === 0xc0 ? 'program' : 'other', ch, a: bytes[p++] });
        else {
          const a = bytes[p++];
          const v = bytes[p++];
          evs.push({ tick, kind: hi === 0x90 && v > 0 ? 'on' : hi === 0x80 || hi === 0x90 ? 'off' : 'other', ch, a, b: v });
        }
      }
    }
    tracks.push(evs);
  }
  return { format, division, tracks };
}

const abc = (head: string, body: string): Score => importAbc(`X:1\nT:T\n${head}\nK:C\n${body}\n`).score;
const ons = (m: Midi, track = 1): Ev[] => m.tracks[track].filter((e) => e.kind === 'on');

describe('M9-9: MIDI export', () => {
  it('MI1: header, one track per part plus the tempo track, and every track ends with end-of-track', () => {
    const m = parse(exportMidi(buildK545Mm1to7()));
    expect(m.format).toBe(1);
    expect(m.division).toBe(960);
    expect(m.tracks).toHaveLength(buildK545Mm1to7().parts.length + 1);
    for (const t of m.tracks) {
      const last = t[t.length - 1];
      expect(last.kind).toBe('meta');
      expect(last.meta).toBe(0x2f);
    }
  });

  it('MI2: a quarter note is 960 ticks, with the right pitches, tempo, metre and key', () => {
    const m = parse(exportMidi(abc('M:4/4\nL:1/4\nQ:1/4=120', 'C D E F|')));
    expect(ons(m).map((e) => e.tick)).toEqual([0, 960, 1920, 2880]);
    expect(ons(m).map((e) => e.a)).toEqual([60, 62, 64, 65]);
    const meta = m.tracks[0].filter((e) => e.kind === 'meta');
    expect(meta.find((e) => e.meta === 0x51)?.data).toEqual([0x07, 0xa1, 0x20]);
    expect(meta.find((e) => e.meta === 0x58)?.data).toEqual([4, 2, 24, 8]);
    expect(meta.find((e) => e.meta === 0x59)?.data).toEqual([0, 0]);
  });

  it('MI3: repeats are played out in the file', () => {
    const m = parse(exportMidi(abc('M:2/4\nL:1/4', '|: C D :|')));
    expect(ons(m).map((e) => e.a)).toEqual([60, 62, 60, 62]);
    expect(ons(m).map((e) => e.tick)).toEqual([0, 960, 1920, 2880]);
  });

  it('MI4: a tied note is one long note', () => {
    const m = parse(exportMidi(abc('M:4/4\nL:1/4', 'C-C D2|')));
    const notes = ons(m);
    expect(notes).toHaveLength(2);
    const off = m.tracks[1].find((e) => e.kind === 'off' && e.a === 60);
    expect(off?.tick).toBe(1920);
  });

  it('MI5: a tempo change and a metre change appear as events at the right tick', () => {
    const m = parse(exportMidi(abc('M:4/4\nL:1/4\nQ:1/4=120', 'C D E F| [Q:1/4=60][M:3/4] C D E|')));
    const tempos = m.tracks[0].filter((e) => e.kind === 'meta' && e.meta === 0x51);
    expect(tempos.map((e) => e.tick)).toEqual([0, 3840]);
    expect(tempos[1].data).toEqual([0x0f, 0x42, 0x40]);
    const times = m.tracks[0].filter((e) => e.kind === 'meta' && e.meta === 0x58);
    expect(times.map((e) => e.tick)).toEqual([0, 3840]);
    const second = ons(m).filter((e) => e.tick >= 3840).map((e) => e.tick);
    expect(second).toEqual([3840, 4800, 5760]);
  });

  it('MI6: every part has its own channel and a General MIDI program', () => {
    const text = 'X:1\nT:T\nM:4/4\nL:1/4\nV:A name="Flute"\nV:B name="Piano"\nK:C\nV:A\nC D E F|\nV:B\nC,4|\n';
    const score = importAbc(text).score;
    const m = parse(exportMidi(score));
    const programs = m.tracks.slice(1).map((t) => t.find((e) => e.kind === 'program'));
    expect(programs.map((e) => e?.a)).toEqual([73, 0]);
    expect(new Set(programs.map((e) => e?.ch)).size).toBe(2);
    expect(gmProgram({ instrument: 'violin', name: 'x' })).toBe(40);
    expect(gmProgram({ instrument: 'default', name: 'Alto Sax' })).toBe(65);
    expect(gmProgram({ instrument: 'alto-sax', name: 'x' })).toBe(65);
    expect(gmProgram({ instrument: 'default', name: 'Tuba' })).toBe(0);
  });

  it('MI7: dynamics become velocity on the playback scale', () => {
    const m = parse(exportMidi(abc('M:4/4\nL:1/4', '!pp!C !ff!D E F|')));
    const v = ons(m).map((e) => e.b);
    expect(v[0]).toBe(32);
    expect(v[1]).toBe(127);
  });

  it('MI8: the note count equals the playback schedule, and every note-on has its note-off', () => {
    for (const build of [buildK545Mm1to7, buildSchubertD547Mm1to5, buildBreidenbachMeditationMm13to21, buildHoffstetterSerenadeMm0to8]) {
      const score = build();
      const m = parse(exportMidi(score));
      const total = m.tracks.slice(1).reduce((t, tr) => t + tr.filter((e) => e.kind === 'on').length, 0);
      expect(total).toBe(buildSchedule(score).notes.length);
      for (const tr of m.tracks.slice(1)) {
        const open = new Map<string, number>();
        for (const e of tr) {
          const k = `${e.ch}:${e.a}`;
          if (e.kind === 'on') open.set(k, (open.get(k) ?? 0) + 1);
          if (e.kind === 'off') open.set(k, (open.get(k) ?? 0) - 1);
        }
        expect([...open.values()].every((n) => n === 0)).toBe(true);
      }
    }
  });
});
