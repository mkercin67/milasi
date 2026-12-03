// SPDX-License-Identifier: GPL-3.0-or-later
// M12-5: chord symbols and fingering in ABC: import of "Am" annotations and !1!-!5! decorations, export, round trip.
import { describe, expect, it } from 'vitest';
import { formatChordSymbol } from '../../src/core/chordSymbol';
import { createEmptyScore, createNote, createPitch, createRest } from '../../src/core/factory';
import type { NoteEvent, Score, ScoreEvent } from '../../src/core/model';
import { setChordSymbol, setFingering } from '../../src/core/notationCommands';
import { exportAbc } from '../../src/io/abc/export';
import { importAbc } from '../../src/io/abc/import';

const flat = (s: Score): ScoreEvent[] => s.measures.flatMap((m) => s.parts[0].staves[0].measures[m.id].voices[0].events);
const head = (body: string): string => `X:1\nT:Test\nM:4/4\nL:1/4\nK:C\n${body}\n`;
const symbols = (s: Score): Array<string | undefined> => flat(s).map((e) => (e.chordSymbol ? formatChordSymbol(e.chordSymbol) : undefined));

function lead(): Score {
  let score = createEmptyScore({ numMeasures: 2 });
  const notes = (['C', 'D', 'E', 'F'] as const).map((s) => createNote({ pitches: [createPitch(s, 5, 0)], baseType: 'quarter' }));
  const chord = createNote({ pitches: [createPitch('C', 5, 0), createPitch('E', 5, 0), createPitch('G', 5, 0)], baseType: 'whole' });
  score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = notes;
  score.parts[0].staves[0].measures[score.measures[1].id].voices[0].events = [chord];
  score = setChordSymbol(notes[0].id, 'Am7').apply(score);
  score = setChordSymbol(notes[2].id, 'Bb/D').apply(score);
  score = setChordSymbol(notes[3].id, 'F#m7b5').apply(score);
  score = setChordSymbol(chord.id, 'Cmaj7').apply(score);
  score = setFingering(notes[0].id, 0, 2).apply(score);
  score = setFingering(chord.id, 0, 1).apply(score);
  score = setFingering(chord.id, 2, 4).apply(score);
  return score;
}

describe('M12-5: chord symbols and fingering in ABC', () => {
  it('AC1: quoted chords before a note become the chord symbols of the notes', () => {
    const { score, issues } = importAbc(head('"Am"C "G/B"D "Cmaj7"E "F#m7b5"F|'));
    expect(symbols(score)).toEqual(['Am', 'G/B', 'Cmaj7', 'F♯m7♭5']);
    expect(issues).toHaveLength(0);
  });

  it('AC2: a quoted text that starts with ^ stays a text mark and a chord symbol can stand beside it', () => {
    const { score } = importAbc(head('"Am""^dolce"C D E F|'));
    const first = flat(score)[0];
    expect(first.chordSymbol && formatChordSymbol(first.chordSymbol)).toBe('Am');
    expect(first.texts?.map((t) => t.text)).toEqual(['dolce']);
  });

  it('AC3: a finger decoration goes to the note, and for a chord to its top tone', () => {
    const { score, issues } = importAbc(head('!3!C !1!D !5![CEG] !0!F|'));
    const ev = flat(score) as NoteEvent[];
    expect(ev[0].pitches[0].fingering).toBe(3);
    expect(ev[1].pitches[0].fingering).toBe(1);
    expect(ev[2].pitches.map((p) => p.fingering)).toEqual([undefined, undefined, 5]);
    expect(ev[3].pitches[0].fingering).toBe(0);
    expect(issues).toHaveLength(0);
  });

  it('AC4: a chord symbol on a rest is kept, a second one for the same note and a finger on a rest are reported', () => {
    const { score, issues } = importAbc(head('"Dm"z "G7""C7"C !2!z D|'));
    expect(symbols(score)).toEqual(['Dm', 'G7', undefined, undefined]);
    expect(issues.filter((i) => i.code === 'chord-symbol-unattached')).toHaveLength(1);
    expect(issues.filter((i) => i.code === 'fingering-unsupported')).toHaveLength(1);
  });

  it('AC5: the export writes the symbols in ASCII and one finger per note, the top tone for a chord', () => {
    const abc = exportAbc(lead());
    expect(abc).toContain('"Am7"');
    expect(abc).toContain('"Bb/D"');
    expect(abc).toContain('"F#m7b5"');
    expect(abc).toContain('"Cmaj7"');
    expect(abc).not.toMatch(/[♯♭]/);
    expect(abc).toContain('!2!');
    expect(abc).toContain('!4!');
    expect(abc).not.toContain('!1!');
  });

  it('AC6: export then import gives back the symbols and the fingers, a second export is identical, and nothing is reported', () => {
    const first = exportAbc(lead());
    const { score, issues } = importAbc(first);
    expect(issues).toHaveLength(0);
    expect(symbols(score)).toEqual(['Am7', undefined, 'B♭/D', 'F♯m7♭5', 'Cmaj7']);
    const ev = flat(score) as NoteEvent[];
    expect(ev[0].pitches[0].fingering).toBe(2);
    expect(ev[4].pitches.map((p) => p.fingering)).toEqual([undefined, undefined, 4]);
    expect(exportAbc(score)).toBe(first);
  });

  it('AC7: a measure rest with a chord symbol is written as a rest, not as Z, so the symbol survives', () => {
    let score = createEmptyScore({ numMeasures: 1 });
    const rest = createRest({ baseType: 'whole' });
    score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = [rest];
    score = setChordSymbol(rest.id, 'Em').apply(score);
    const abc = exportAbc(score);
    expect(abc).toContain('"Em"z');
    expect(symbols(importAbc(abc).score)).toEqual(['Em']);
  });

  it('AC8: a symbol kept as text that starts with a text mark sign does not turn into a text mark', () => {
    let score = createEmptyScore({ numMeasures: 1 });
    const note = createNote({ pitches: [createPitch('C', 5, 0)], baseType: 'whole' });
    score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = [note];
    score = setChordSymbol(note.id, '^N.C.').apply(score);
    const back = flat(importAbc(exportAbc(score)).score)[0];
    expect(back.texts).toBeUndefined();
    expect(back.chordSymbol).toBeDefined();
  });
});
