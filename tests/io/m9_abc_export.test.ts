// SPDX-License-Identifier: GPL-3.0-or-later
// M9-8: ABC export: structure, and the round trip through the ABC import.
import { describe, expect, it } from 'vitest';
import type { NoteEvent, Score, ScoreEvent, Staff } from '../../src/core/model';
import { exportAbc } from '../../src/io/abc/export';
import { importAbc } from '../../src/io/abc/import';
import { buildBreidenbachMeditationMm13to21 } from '../fixtures/breidenbachMeditationMm13to21';
import { buildBreidenbachMeditationMm148to153 } from '../fixtures/breidenbachMeditationMm148to153';
import { buildHoffstetterSerenadeMm0to8 } from '../fixtures/hoffstetterSerenadeMm0to8';
import { buildK545Mm1to7 } from '../fixtures/mozartK545Mm1to7';
import { buildSchubertD547Mm1to5 } from '../fixtures/schubertD547Mm1to5';

const FIXTURES: Array<[string, () => Score]> = [
  ['K545', buildK545Mm1to7],
  ['D547', buildSchubertD547Mm1to5],
  ['Meditation 13-21', buildBreidenbachMeditationMm13to21],
  ['Meditation 148-153', buildBreidenbachMeditationMm148to153],
  ['Serenade', buildHoffstetterSerenadeMm0to8],
];

function summary(e: ScoreEvent): unknown {
  if (e.kind === 'rest') return { k: 'r', d: e.duration, t: e.tuplet, f: e.fermata };
  const n = e as NoteEvent;
  return {
    k: 'n', d: n.duration, t: n.tuplet,
    p: n.pitches.map((p) => `${p.step}${p.octave}:${p.alter}${p.tiedToNext ? '~' : ''}`),
    a: [...n.articulations].sort(), dyn: n.dynamic, o: n.ornament, f: n.fermata, ph: n.phraseMark === 'breath' ? 'breath' : undefined,
    g: (n.graces ?? []).map((g) => `${g.kind}:${g.pitch.step}${g.pitch.octave}:${g.pitch.alter}:${g.baseType}`),
    l: (n.lyrics ?? []).map((l) => l.text),
  };
}

/** One entry per voice stream, in the order the export writes them: measures with events, slurs and hairpins by position. */
function streamOf(score: Score, staff: Staff, voiceIndex: number): { measures: unknown[]; slurs: unknown[]; hairpins: unknown[]; present: boolean[] } {
  const index = new Map<string, number>();
  let n = 0;
  const measures: unknown[] = [];
  const present: boolean[] = [];
  for (const m of score.measures) {
    const evs = staff.measures[m.id]?.voices.find((v) => v.voiceIndex === voiceIndex)?.events;
    present.push(Boolean(evs));
    measures.push((evs ?? []).map((e) => { index.set(e.id, n++); return summary(e); }));
  }
  const slurs = (staff.slurs ?? []).filter((s) => index.has(s.startEventId) && index.has(s.endEventId)).map((s) => [index.get(s.startEventId), index.get(s.endEventId)]);
  const hairpins = (staff.hairpins ?? []).filter((h) => index.has(h.startEventId) && index.has(h.endEventId)).map((h) => [h.type, index.get(h.startEventId), index.get(h.endEventId)]);
  return { measures, slurs, hairpins, present };
}

function originalStreams(score: Score): Array<ReturnType<typeof streamOf>> {
  const out: Array<ReturnType<typeof streamOf>> = [];
  for (const p of score.parts) for (const st of p.staves) {
    const indexes = new Set<number>([1]);
    for (const m of score.measures) for (const v of st.measures[m.id]?.voices ?? []) indexes.add(v.voiceIndex);
    for (const vi of [...indexes].sort((a, b) => a - b)) out.push(streamOf(score, st, vi));
  }
  return out;
}

describe('M9-8: ABC export', () => {
  it('AX1: the header has title, composer, metre, unit length, key, one V: per staff, and the body follows', () => {
    const text = exportAbc(buildK545Mm1to7());
    const lines = text.split('\n');
    expect(lines[0]).toBe('X:1');
    expect(text).toContain('\nT:');
    expect(text).toContain('\nC:W. A. Mozart');
    expect(text).toMatch(/\nM:C\n/);
    expect(text).toMatch(/\nL:1\/\d+\n/);
    expect(text).toContain('V:P1 clef=treble');
    expect(text).toContain('V:P1b clef=');
    expect(text.indexOf('\nK:')).toBeGreaterThan(text.indexOf('V:P1b'));
    expect(text.endsWith('\n')).toBe(true);
  });

  it('AX2: every fixture survives export then import: notes, rhythm, ties, marks, lyrics, slurs, hairpins and measure data', () => {
    for (const [name, build] of FIXTURES) {
      const original = build();
      const back = importAbc(exportAbc(original)).score;
      const a = originalStreams(original);
      expect(back.measures.length, name).toBe(original.measures.length);
      const b: Array<ReturnType<typeof streamOf>> = [];
      for (const p of back.parts) b.push(streamOf(back, p.staves[0], 1));
      expect(b.length, name).toBe(a.length);
      a.forEach((s, k) => {
        s.measures.forEach((m, mi) => {
          if (s.present[mi]) expect(JSON.stringify(b[k].measures[mi]), `${name} stream ${k} measure ${mi}`).toBe(JSON.stringify(m));
        });
        expect(JSON.stringify(b[k].slurs), `${name} slurs ${k}`).toBe(JSON.stringify(s.slurs));
        expect(JSON.stringify(b[k].hairpins), `${name} hairpins ${k}`).toBe(JSON.stringify(s.hairpins));
      });
      original.measures.forEach((m, i) => {
        const r = back.measures[i];
        expect(r.keySig, `${name} key ${i}`).toBe(m.keySig);
        expect(r.timeSig, `${name} time ${i}`).toEqual(m.timeSig);
        expect(Boolean(r.repeatStart), `${name} repeatStart ${i}`).toBe(Boolean(m.repeatStart));
        expect(Boolean(r.repeatEnd), `${name} repeatEnd ${i}`).toBe(Boolean(m.repeatEnd));
        expect(r.actualTicks, `${name} actual ${i}`).toBe(m.actualTicks);
      });
      expect(back.meta.title).toBe(original.meta.title);
      expect(back.meta.composer).toBe(original.meta.composer);
    }
  });

  it('AX3: a rich tune is stable: import, export, import gives the same events', () => {
    const src = [
      'X:1', 'T:Rich', 'C:Me', 'M:3/4', 'L:1/8', 'Q:1/4=90', 'K:Eb',
      '|: !p!(C2 ^D E)!trill! [CEG]2- [CEG] | (3FGA B2 z2 | {g}A2 {/g}B2 !fermata!c2 :|',
      'w: la la_ la la | ya * ha',
      '|1 !crescendo(! e2 d2 .c2 | !crescendo)! B6 :|2 =B2 _B2 A2 |]',
    ].join('\n');
    const first = importAbc(src).score;
    const second = importAbc(exportAbc(first)).score;
    const a = originalStreams(first);
    const b = originalStreams(second);
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
    expect(second.measures.map((m) => [m.repeatStart, m.repeatEnd, m.volta?.number, m.endBarline])).toEqual(first.measures.map((m) => [m.repeatStart, m.repeatEnd, m.volta?.number, m.endBarline]));
    expect(second.measures[0].tempo?.bpm).toBe(90);
  });

  it('AX4: accidentals follow the ABC bar rule: written when they differ, repeated after the bar line', () => {
    const first = importAbc('X:1\nT:A\nL:1/4\nK:C\nF ^F F =F | F F|\n').score;
    const body = exportAbc(first).split('\n').filter((l) => l.startsWith('F2') || l.startsWith('F '))[0] ?? '';
    expect(body).toContain('F2 ^F2 F2 =F2 | F2 F2');
    const inKeyD = exportAbc(importAbc('X:1\nT:A\nL:1/4\nK:D\n=F F | F F|\n').score);
    expect(inKeyD).toContain('=F2 F2 | F2 F2');
  });

  it('AX5: a pick-up measure, a metre change and a clef change come back', () => {
    const src = 'X:1\nT:B\nM:4/4\nL:1/8\nK:C\nG2 | c4 G2 e2 | [M:3/4] c2 [K:clef=bass] G2 E2 |\n';
    const first = importAbc(src).score;
    const second = importAbc(exportAbc(first)).score;
    expect(second.measures[0].actualTicks).toBe(960);
    expect(second.measures[2].timeSig).toEqual({ num: 3, den: 4 });
    expect(second.parts[0].staves[0].clefChanges?.length).toBe(1);
    expect(second.parts[0].staves[0].clefChanges?.[0].clef.sign).toBe('F');
  });

  it('AX6: a title with quotes, line breaks and Turkish letters stays on one line and survives', () => {
    const first = importAbc('X:1\nT:Kuşköy "Zeybeği"\nL:1/4\nK:C\nC D E F|\n').score;
    first.meta.title = 'Kuşköy\n"Zeybeği"';
    const text = exportAbc(first);
    expect(text.split('\n').some((l) => l.startsWith('T:Kuşköy "Zeybeği"'))).toBe(true);
    expect(importAbc(text).score.meta.title).toBe('Kuşköy "Zeybeği"');
  });
});
