// SPDX-License-Identifier: GPL-3.0-or-later
// M12-1: chord symbols and fingering numbers in the core: parser, text, commands, validation, paste, transposition.
import { describe, expect, it } from 'vitest';
import { pasteEvents } from '../../src/core/clipboard';
import { formatChordSymbol, isValidChordSymbol, isValidFinger, parseChordSymbol } from '../../src/core/chordSymbol';
import { createEmptyScore, createNote, createPitch, createRest } from '../../src/core/factory';
import { CHORD_KINDS, type ChordKind, type ChordSymbol, type NoteEvent, type Score, type ScoreEvent } from '../../src/core/model';
import { setChordSymbol, setFingering, toggleTie } from '../../src/core/notationCommands';
import { transposeOctave, transposeSemitone, withoutFingering } from '../../src/core/pitch';
import { validateScore } from '../../src/core/validate';

const eventsOf = (s: Score, m = 0): ScoreEvent[] => s.parts[0].staves[0].measures[s.measures[m].id].voices[0].events;
const codes = (s: Score): string[] => validateScore(s).map((p) => p.code);

/** Three measures: m. 1 has C E G C (quarters), m. 2 has four quarter rests, m. 3 is empty. */
function build(): { score: Score; notes: NoteEvent[]; rest: ScoreEvent } {
  const score = createEmptyScore({ numMeasures: 3 });
  const notes = (['C', 'E', 'G', 'C'] as const).map((s, i) => createNote({ pitches: [createPitch(s, i === 3 ? 5 : 4, 0)], baseType: 'quarter' }));
  const rest = createRest({ baseType: 'quarter' });
  score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = notes;
  score.parts[0].staves[0].measures[score.measures[1].id].voices[0].events = [rest, createRest({ baseType: 'quarter' }), createRest({ baseType: 'quarter' }), createRest({ baseType: 'quarter' })];
  return { score, notes, rest };
}

describe('M12-1: chord symbols and fingering', () => {
  it('CS1: usual spellings are read as the expected root, kind and bass', () => {
    const table: Array<[string, ChordKind, string, number, string?]> = [
      ['C', 'major', 'C', 0],
      ['Cmaj', 'major', 'C', 0],
      ['Dm', 'minor', 'D', 0],
      ['Dmin', 'minor', 'D', 0],
      ['D-', 'minor', 'D', 0],
      ['D#m', 'minor', 'D', 1],
      ['D♯m', 'minor', 'D', 1],
      ['G#m', 'minor', 'G', 1],
      ['Bb', 'major', 'B', -1],
      ['B♭', 'major', 'B', -1],
      ['A#', 'major', 'A', 1],
      ['Bbm', 'minor', 'B', -1],
      ['Bm', 'minor', 'B', 0],
      ['G7', 'dominant7', 'G', 0],
      ['Cmaj7', 'major7', 'C', 0],
      ['CM7', 'major7', 'C', 0],
      ['CΔ', 'major7', 'C', 0],
      ['CMAJ7', 'major7', 'C', 0],
      ['Am7', 'minor7', 'A', 0],
      ['Amin7', 'minor7', 'A', 0],
      ['A-7', 'minor7', 'A', 0],
      ['Bdim', 'diminished', 'B', 0],
      ['B°', 'diminished', 'B', 0],
      ['Bdim7', 'diminished7', 'B', 0],
      ['B°7', 'diminished7', 'B', 0],
      ['F#m7b5', 'half-diminished', 'F', 1],
      ['F#m7♭5', 'half-diminished', 'F', 1],
      ['Bø', 'half-diminished', 'B', 0],
      ['Caug', 'augmented', 'C', 0],
      ['C+', 'augmented', 'C', 0],
      ['Csus4', 'sus4', 'C', 0],
      ['Csus', 'sus4', 'C', 0],
      ['Dsus2', 'sus2', 'D', 0],
      ['C6', 'major6', 'C', 0],
      ['Cm6', 'minor6', 'C', 0],
      ['G9', 'dominant9', 'G', 0],
      ['C5', 'power', 'C', 0],
      ['  Em  ', 'minor', 'E', 0],
    ];
    for (const [text, kind, step, alter] of table) {
      const s = parseChordSymbol(text);
      expect(s && 'root' in s ? [s.kind, s.root.step, s.root.alter] : text).toEqual([kind, step, alter]);
    }
  });

  it('CS2: a slash chord has its bass; Bb, B-flat and A-sharp are three different roots', () => {
    expect(parseChordSymbol('C/E')).toEqual({ root: { step: 'C', alter: 0 }, kind: 'major', bass: { step: 'E', alter: 0 } });
    expect(parseChordSymbol('Bb/D')).toEqual({ root: { step: 'B', alter: -1 }, kind: 'major', bass: { step: 'D', alter: 0 } });
    expect(parseChordSymbol('G7/B')).toEqual({ root: { step: 'G', alter: 0 }, kind: 'dominant7', bass: { step: 'B', alter: 0 } });
    expect(parseChordSymbol('Am/G#')).toEqual({ root: { step: 'A', alter: 0 }, kind: 'minor', bass: { step: 'G', alter: 1 } });
    expect(parseChordSymbol('B')).toEqual({ root: { step: 'B', alter: 0 }, kind: 'major' });
    expect(parseChordSymbol('Bb')).not.toEqual(parseChordSymbol('B'));
    expect(parseChordSymbol('Bb')).not.toEqual(parseChordSymbol('A#'));
  });

  it('CS3: text that is not understood is kept as text, cut at 24 characters; blank input removes the symbol', () => {
    expect(parseChordSymbol('C7(b9)')).toEqual({ text: 'C7(b9)' });
    expect(parseChordSymbol('N.C.')).toEqual({ text: 'N.C.' });
    expect(parseChordSymbol('Cx')).toEqual({ text: 'Cx' });
    expect(parseChordSymbol('C/H')).toEqual({ text: 'C/H' });
    expect(parseChordSymbol('c')).toEqual({ text: 'c' });
    expect(parseChordSymbol('Z' + 'x'.repeat(40))).toEqual({ text: 'Z' + 'x'.repeat(23) });
    expect(parseChordSymbol('a\nb')).toEqual({ text: 'a b' });
    expect(parseChordSymbol('   ')).toBeUndefined();
    expect(parseChordSymbol('')).toBeUndefined();
  });

  it('CS4: the canonical text is stable: reading it back gives the same symbol and the same text', () => {
    const roots = [
      { step: 'C', alter: 0 },
      { step: 'D', alter: 1 },
      { step: 'B', alter: -1 },
    ] as const;
    for (const kind of CHORD_KINDS) {
      for (const root of roots) {
        for (const bass of [undefined, { step: 'E', alter: 0 } as const, { step: 'F', alter: 1 } as const]) {
          const symbol: ChordSymbol = bass ? { root, kind, bass } : { root, kind };
          const text = formatChordSymbol(symbol);
          expect(parseChordSymbol(text)).toEqual(symbol);
          expect(formatChordSymbol(parseChordSymbol(text) as ChordSymbol)).toBe(text);
        }
      }
    }
    expect(formatChordSymbol(parseChordSymbol('D#m') as ChordSymbol)).toBe('D♯m');
    expect(formatChordSymbol(parseChordSymbol('Cmaj7') as ChordSymbol)).toBe('Cmaj7');
    expect(formatChordSymbol(parseChordSymbol('Gm7b5') as ChordSymbol)).toBe('Gm7♭5');
    expect(formatChordSymbol(parseChordSymbol('G7/B') as ChordSymbol)).toBe('G7/B');
    expect(formatChordSymbol({ text: 'N.C.' })).toBe('N.C.');
  });

  it('CS5: a chord symbol is set, replaced and removed on a note and on a rest, and the old score stays as it was', () => {
    const { score, notes, rest } = build();
    const first = setChordSymbol(notes[0].id, 'Am7').apply(score);
    expect(eventsOf(first)[0].chordSymbol).toEqual({ root: { step: 'A', alter: 0 }, kind: 'minor7' });
    expect(eventsOf(score)[0].chordSymbol).toBeUndefined();
    const second = setChordSymbol(notes[0].id, 'D#m').apply(first);
    expect(formatChordSymbol(eventsOf(second)[0].chordSymbol as ChordSymbol)).toBe('D♯m');
    const onRest = setChordSymbol(rest.id, 'N.C.').apply(second);
    expect(eventsOf(onRest, 1)[0].chordSymbol).toEqual({ text: 'N.C.' });
    expect(eventsOf(onRest)[1].chordSymbol).toBeUndefined();
    const removed = setChordSymbol(notes[0].id, '  ').apply(onRest);
    expect(eventsOf(removed)[0].chordSymbol).toBeUndefined();
    expect(setChordSymbol(notes[1].id, undefined).apply(first)).toEqual(first);
    expect(codes(onRest)).toEqual([]);
  });

  it('CS6: a finger is set on one tone of a chord, replaced and removed; rests, missing tones and bad numbers change nothing', () => {
    const score = createEmptyScore({ numMeasures: 1 });
    const chord = createNote({ pitches: [createPitch('C', 4, 0), createPitch('E', 4, 0), createPitch('G', 4, 0)], baseType: 'half' });
    const rest = createRest({ baseType: 'half' });
    score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = [chord, rest];
    const a = setFingering(chord.id, 0, 1).apply(score);
    const b = setFingering(chord.id, 2, 5).apply(a);
    const tones = (eventsOf(b)[0] as NoteEvent).pitches.map((p) => p.fingering);
    expect(tones).toEqual([1, undefined, 5]);
    expect((eventsOf(score)[0] as NoteEvent).pitches[0].fingering).toBeUndefined();
    const c = setFingering(chord.id, 0, 0).apply(b);
    expect((eventsOf(c)[0] as NoteEvent).pitches[0].fingering).toBe(0);
    const d = setFingering(chord.id, 0, undefined).apply(c);
    expect((eventsOf(d)[0] as NoteEvent).pitches.map((p) => p.fingering)).toEqual([undefined, undefined, 5]);
    expect(setFingering(rest.id, 0, 2).apply(d)).toEqual(d);
    expect(setFingering(chord.id, 7, 2).apply(d)).toEqual(d);
    expect(setFingering(chord.id, 0, 6 as never).apply(d)).toEqual(d);
    expect(codes(b)).toEqual([]);
  });

  it('CS7: the validator accepts good chord symbols and fingers and reports bad ones', () => {
    const { score, notes } = build();
    expect(isValidChordSymbol({ root: { step: 'C', alter: 0 }, kind: 'major' })).toBe(true);
    expect(isValidChordSymbol({ text: 'C7(b9)' })).toBe(true);
    expect(isValidChordSymbol({ root: { step: 'H', alter: 0 }, kind: 'major' })).toBe(false);
    expect(isValidChordSymbol({ root: { step: 'C', alter: 3 }, kind: 'major' })).toBe(false);
    expect(isValidChordSymbol({ root: { step: 'C', alter: 0 }, kind: 'blues' })).toBe(false);
    expect(isValidChordSymbol({ text: '' })).toBe(false);
    expect(isValidChordSymbol({ text: 'x'.repeat(25) })).toBe(false);
    expect(isValidChordSymbol('Am')).toBe(false);
    expect(isValidFinger(5)).toBe(true);
    expect(isValidFinger(6)).toBe(false);
    expect(isValidFinger('1')).toBe(false);
    const bad = structuredClone(score);
    (eventsOf(bad)[0] as { chordSymbol?: unknown }).chordSymbol = { text: ' ' };
    (eventsOf(bad)[1] as NoteEvent).pitches[0].fingering = 9 as never;
    expect(codes(bad)).toContain('invalid-chord-symbol');
    expect(codes(bad)).toContain('invalid-fingering');
    expect(notes.length).toBe(4);
  });

  it('CS8: pasted notes and rests keep the chord symbol and the fingers', () => {
    const { score, notes, rest } = build();
    let marked = setChordSymbol(notes[0].id, 'Cmaj7').apply(score);
    marked = setFingering(notes[0].id, 0, 3).apply(marked);
    marked = setChordSymbol(rest.id, 'N.C.').apply(marked);
    const src = eventsOf(marked)[0] as NoteEvent;
    const restSrc = eventsOf(marked, 1)[0];
    const target = { staffId: marked.parts[0].staves[0].id, voiceIndex: 1 as const, startMeasureId: marked.measures[2].id, startOffsetTicks: 0 };
    const pasted = pasteEvents(marked, target, [src, restSrc]);
    const got = eventsOf(pasted, 2);
    expect(got[0].chordSymbol).toEqual({ root: { step: 'C', alter: 0 }, kind: 'major7' });
    expect((got[0] as NoteEvent).pitches[0].fingering).toBe(3);
    expect(got[1].chordSymbol).toEqual({ text: 'N.C.' });
    expect(got[0].id).not.toBe(src.id);
    expect(codes(pasted).filter((c) => c !== 'measure-underfull')).toEqual([]);
  });

  it('CS9: a note pasted across a bar line keeps the chord symbol and the finger on its first slice only', () => {
    const score = createEmptyScore({ numMeasures: 3 });
    const whole = createNote({ pitches: [createPitch('C', 4, 0)], baseType: 'whole' });
    score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = [whole];
    let marked = setChordSymbol(whole.id, 'F').apply(score);
    marked = setFingering(whole.id, 0, 2).apply(marked);
    const src = eventsOf(marked)[0];
    const target = { staffId: marked.parts[0].staves[0].id, voiceIndex: 1 as const, startMeasureId: marked.measures[1].id, startOffsetTicks: 1920 };
    const pasted = pasteEvents(marked, target, [src]);
    const firstSlice = eventsOf(pasted, 1).find((e) => e.kind === 'note' && e.pitches[0].fingering !== undefined) as NoteEvent;
    expect(firstSlice.pitches[0].fingering).toBe(2);
    expect(firstSlice.chordSymbol).toEqual({ root: { step: 'F', alter: 0 }, kind: 'major' });
    const second = eventsOf(pasted, 2)[0] as NoteEvent;
    expect(second.kind).toBe('note');
    expect(second.pitches[0].fingering).toBeUndefined();
    expect(second.chordSymbol).toBeUndefined();
  });

  it('CS10: a pitch moved to another octave or semitone loses its finger; one that stays keeps it', () => {
    const p = { ...createPitch('C', 4, 0), fingering: 3 as const, tiedToNext: true };
    expect(transposeOctave(p, 1)).toEqual({ step: 'C', octave: 5, alter: 0, tiedToNext: true });
    expect(transposeSemitone(p, 'up').fingering).toBeUndefined();
    expect(transposeSemitone(p, 'down').fingering).toBeUndefined();
    const top = { ...createPitch('C', 8, 0), fingering: 4 as const };
    expect(transposeOctave(top, 1).fingering).toBe(4);
    expect(withoutFingering(p)).toEqual({ step: 'C', octave: 4, alter: 0, tiedToNext: true });
    expect(withoutFingering({ step: 'D', octave: 3, alter: 0 })).toEqual({ step: 'D', octave: 3, alter: 0 });
  });

  it('CS11: tying works whatever fingers the two notes have', () => {
    const score = createEmptyScore({ numMeasures: 1 });
    const a = createNote({ pitches: [{ ...createPitch('C', 4, 0), fingering: 1 }], baseType: 'quarter' });
    const b = createNote({ pitches: [{ ...createPitch('C', 4, 0), fingering: 2 }], baseType: 'quarter' });
    score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = [a, b, createRest({ baseType: 'half' })];
    const tied = toggleTie(a.id, 0).apply(score);
    expect((eventsOf(tied)[0] as NoteEvent).tiedToNext).toBe(true);
    expect(codes(tied)).toEqual([]);
  });
});
