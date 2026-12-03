// SPDX-License-Identifier: GPL-3.0-or-later
// M9-7: ABC import. The tunes are small and written for these tests.
import { describe, expect, it } from 'vitest';
import type { NoteEvent, Score, ScoreEvent } from '../../src/core/model';
import { validateScore } from '../../src/core/validate';
import { AbcImportError, importAbc } from '../../src/io/abc/import';

const flat = (score: Score, part = 0, measure?: number): ScoreEvent[] => {
  const staff = score.parts[part].staves[0];
  const ms = measure === undefined ? score.measures : [score.measures[measure]];
  return ms.flatMap((m) => staff.measures[m.id].voices[0].events);
};
const notes = (score: Score, part = 0): NoteEvent[] => flat(score, part).filter((e): e is NoteEvent => e.kind === 'note');
const name = (n: NoteEvent): string => n.pitches.map((p) => `${p.step}${p.alter > 0 ? '#' : p.alter < 0 ? 'b' : ''}${p.octave}`).join('+');
const head = (extra: string, body: string): string => `X:1\nT:Test\n${extra}\nK:C\n${body}\n`;
const refused = (text: string): boolean => {
  try {
    importAbc(text);
    return false;
  } catch (e) {
    return e instanceof AbcImportError;
  }
};

describe('M9-7: ABC import', () => {
  it('AB1: title, subtitle, composer, key, metre and tempo are read from the header', () => {
    const { score } = importAbc('X:1\nT:Main\nT:Second\nC:Somebody\nM:3/4\nL:1/4\nQ:3/8=60\nK:Gm\nG A B|\n');
    expect(score.meta.title).toBe('Main');
    expect(score.meta.subtitle).toBe('Second');
    expect(score.meta.composer).toBe('Somebody');
    expect(score.measures[0].keySig).toBe(-2);
    expect(score.measures[0].timeSig).toEqual({ num: 3, den: 4 });
    expect(score.measures[0].tempo?.bpm).toBe(60);
    expect(score.measures[0].tempo?.beatUnit).toBe(1.5);
  });

  it('AB2: pitches, octaves, bar-long accidentals and the key signature', () => {
    const { score } = importAbc(head('L:1/4', "C D E F | G A B c | c' C, ^F F | F =F"));
    expect(notes(score).map(name)).toEqual(['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5', 'C6', 'C3', 'F#4', 'F#4', 'F4', 'F4']);
    const d = importAbc('X:1\nT:D\nL:1/4\nK:D\nF =F F F|\n').score;
    expect(notes(d).map(name)).toEqual(['F#4', 'F4', 'F4', 'F4']);
  });

  it('AB3: lengths, fractions and broken rhythm are exact in ticks', () => {
    const { score } = importAbc(head('L:1/8', 'A2 B/ C// D3/2 | A>B C<D'));
    expect(flat(score).map((e) => e.duration).slice(0, 4)).toEqual([960, 240, 120, 720]);
    const second = flat(score, 0, 1).map((e) => e.duration);
    expect(second.slice(0, 4)).toEqual([720, 240, 240, 720]);
  });

  it('AB4: rests, chords, ties and slurs', () => {
    const { score } = importAbc(head('L:1/4', '[CEG]2 z2 | C-C (CD) |'));
    const ev = flat(score);
    expect(ev[0].kind).toBe('note');
    expect((ev[0] as NoteEvent).pitches).toHaveLength(3);
    expect(ev[1].kind).toBe('rest');
    const m1 = flat(score, 0, 1) as NoteEvent[];
    expect(m1[0].tiedToNext).toBe(true);
    expect(m1[0].pitches[0].tiedToNext).toBe(true);
    expect(m1[1].tiedToNext).toBeUndefined();
    expect(score.parts[0].staves[0].slurs).toHaveLength(1);
  });

  it('AB5: a triplet gets the tuplet ratio and its real duration', () => {
    const { score } = importAbc(head('L:1/8', '(3ABC D2 E2|'));
    const ev = notes(score);
    expect(ev[0].tuplet).toEqual({ actual: 3, normal: 2 });
    expect(ev[0].duration).toBe(320);
    expect(ev[3].tuplet).toBeUndefined();
    expect(flat(score).reduce((t, e) => t + e.duration, 0)).toBe(2880);
  });

  it('AB6: repeats, first and second endings and the final bar', () => {
    const { score } = importAbc(head('L:1/1', '|: C | D :|1 E :|2 F |]'));
    expect(score.measures).toHaveLength(4);
    expect(score.measures[0].repeatStart).toBe(true);
    expect(score.measures[1].repeatEnd).toBe(true);
    expect(score.measures[2].volta?.number).toBe(1);
    expect(score.measures[3].volta?.number).toBe(2);
    expect(score.measures[3].endBarline).toBe('final');
  });

  it('AB7: an underfull first bar is a pick-up measure', () => {
    const { score } = importAbc(head('L:1/8', 'G2 | c4 G2 e2 |'));
    expect(score.measures[0].actualTicks).toBe(960);
    expect(score.measures[1].actualTicks).toBeUndefined();
  });

  it('AB8: ornaments, staccato, fermata, dynamics and a crescendo', () => {
    const { score } = importAbc(head('L:1/4', '!trill!C .D !fermata!E !f!F | !crescendo(! C D !crescendo)! E F |'));
    const n = notes(score);
    expect(n[0].ornament).toBe('trill');
    expect(n[1].articulations).toContain('staccato');
    expect(n[2].fermata).toBe('above');
    expect(n[3].dynamic).toBe('f');
    expect(score.parts[0].staves[0].hairpins).toHaveLength(1);
  });

  it('AB9: voices become parts, Z is whole-measure rests and w: gives lyrics', () => {
    const text = 'X:1\nT:Two\nM:4/4\nL:1/4\nV:A clef=treble name="Upper" snm="Up"\nV:B clef=bass name="Lower"\nK:C\nV:A\nC D E F|\nw: la-la _ ya\nV:B\nZ2|\n';
    const { score } = importAbc(text);
    expect(score.parts.map((p) => p.name)).toEqual(['Upper', 'Lower']);
    expect(score.parts[0].shortName).toBe('Up');
    expect(score.parts[1].staves[0].clef.sign).toBe('F');
    expect(score.measures).toHaveLength(2);
    const lower = flat(score, 1);
    expect(lower.every((e) => e.kind === 'rest')).toBe(true);
    const lyr = notes(score).map((n) => n.lyrics?.[0]?.text);
    expect(lyr).toEqual(['la-', 'la_', 'ya', undefined]);
  });

  it('AB10: grace notes attach to the next note', () => {
    const { score } = importAbc(head('L:1/4', '{g}A {/g}B C D|'));
    const n = notes(score);
    expect(n[0].graces?.[0].kind).toBe('appoggiatura');
    expect(n[1].graces?.[0].kind).toBe('acciaccatura');
  });

  it('AB11: chord symbols, directives and further tunes are reported and the music still arrives', () => {
    const text = 'X:1\nT:A\nM:4/4\nL:1/4\nK:C\n%%MIDI program 73\n"C"C D E F|!segno!G A B c|\n\nX:2\nT:B\nK:C\nC|\n';
    const { score, issues } = importAbc(text);
    const codes = issues.map((i) => i.code);
    expect(codes).not.toContain('abc-chord-symbol');
    expect(codes).toContain('abc-directive');
    expect(codes).toContain('abc-decoration-unsupported');
    expect(codes).toContain('abc-multiple-tunes');
    expect(notes(score)).toHaveLength(8);
    expect(validateScore(score).filter((p) => p.severity === 'error')).toHaveLength(0);
  });

  it('AB12: text that is not ABC, or has no notes, is refused', () => {
    expect(refused('hello world')).toBe(true);
    expect(refused('X:1\nT:x\nC|\n')).toBe(true);
    expect(refused('X:1\nT:x\nK:C\n')).toBe(true);
  });

  it('AB13: hostile input ends quickly and still gives a valid score', () => {
    const start = Date.now();
    const big = importAbc(head('L:1/4', 'Z99999999 | ' + '(((((( '.repeat(2000) + 'C' + ')'.repeat(3000) + ' ' + 'x'.repeat(100000)));
    expect(big.score.measures.length).toBeGreaterThan(0);
    expect(validateScore(big.score).filter((p) => p.severity === 'error')).toHaveLength(0);
    expect(Date.now() - start).toBeLessThan(5000);
  });
});
