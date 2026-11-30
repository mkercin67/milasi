// SPDX-License-Identifier: GPL-3.0-or-later
// M10-5: text marks, rehearsal marks and bowing in ABC: import of annotations and bow decorations, export, round trip.
import { describe, expect, it } from 'vitest';
import { setRehearsal } from '../../src/core/commands';
import { createEmptyScore, createNote, createPitch, createRest } from '../../src/core/factory';
import type { NoteEvent, Score, ScoreEvent, TextMark } from '../../src/core/model';
import { setTextMarks, toggleBowing } from '../../src/core/notationCommands';
import { exportAbc } from '../../src/io/abc/export';
import { importAbc } from '../../src/io/abc/import';

const mark = (text: string, extra: Partial<TextMark> = {}): TextMark => ({ text, style: 'expression', placement: 'above', ...extra });
const flat = (s: Score): ScoreEvent[] => s.measures.flatMap((m) => s.parts[0].staves[0].measures[m.id].voices[0].events);
const head = (body: string): string => `X:1\nT:Test\nM:4/4\nL:1/4\nK:C\n${body}\n`;

function marked(): Score {
  let score = createEmptyScore({ numMeasures: 2 });
  const notes = (['C', 'D', 'E', 'F'] as const).map((s) => createNote({ pitches: [createPitch(s, 5, 0)], baseType: 'quarter' }));
  const rest = createRest({ baseType: 'whole' });
  score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = notes;
  score.parts[0].staves[0].measures[score.measures[1].id].voices[0].events = [rest];
  score = setTextMarks(notes[0].id, [mark('dolce'), mark('poco a poco cresc.', { placement: 'below' })]).apply(score);
  score = setTextMarks(notes[2].id, [mark('pizz.', { style: 'technique' })]).apply(score);
  score = setTextMarks(rest.id, [mark('rit.')]).apply(score);
  score = toggleBowing(notes[1].id, 'down').apply(score);
  score = toggleBowing(notes[2].id, 'up').apply(score);
  score = setRehearsal(score.measures[1].id, 'B').apply(score);
  return score;
}

describe('M10-5: text marks, rehearsal marks and bowing in ABC', () => {
  it('AX1: annotations with ^ and _ become text marks of the next note or rest; a known expression keeps its style; chord symbols stay reported', () => {
    const { score, issues } = importAbc(head('"^dolce"C "_poco a poco cresc."D "^pizz."E "Am"F|"^rit."z4|'));
    const ev = flat(score);
    expect(ev[0].texts).toEqual([mark('dolce')]);
    expect(ev[1].texts).toEqual([mark('poco a poco cresc.', { placement: 'below' })]);
    expect(ev[2].texts).toEqual([mark('pizz.', { style: 'technique' })]);
    expect(ev[3].texts).toBeUndefined();
    expect(ev[4].kind).toBe('rest');
    expect(ev[4].texts).toEqual([mark('rit.')]);
    expect(issues.filter((i) => i.code === 'abc-chord-symbol')).toHaveLength(1);
  });

  it('AX2: !downbow! !upbow! and the shortcuts v and u become bowing', () => {
    const { score, issues } = importAbc(head('!downbow!C !upbow!D vE uF|'));
    expect((flat(score) as NoteEvent[]).map((e) => e.bowing)).toEqual(['down', 'up', 'down', 'up']);
    expect(issues.map((i) => i.code)).not.toContain('abc-decoration-unsupported');
  });

  it('AX3: more than four texts on a note and texts over 64 characters are reported', () => {
    const five = ['a', 'b', 'c', 'd', 'e'].map((w) => `"^${w}"`).join('');
    const { score, issues } = importAbc(head(`${five}"^${'x'.repeat(70)}"C D E F|`));
    expect(flat(score)[0].texts!.map((t) => t.text)).toEqual(['a', 'b', 'c', 'd']);
    const codes = issues.map((i) => i.code);
    expect(codes).toContain('abc-text-limit');
    expect(codes).toContain('abc-text-shortened');
  });

  it('AX4: the export writes annotations, bow decorations and the rehearsal mark above the first event of its measure', () => {
    const abc = exportAbc(marked());
    expect(abc).toContain('"^dolce""_poco a poco cresc."');
    expect(abc).toContain('"^pizz."');
    expect(abc).toContain('!downbow!');
    expect(abc).toContain('!upbow!');
    expect(abc).toMatch(/"\^B""\^rit\."z/);
    const base = marked();
    const quoted = exportAbc(setTextMarks(flat(base)[3].id, [mark('say "hi"')]).apply(base));
    expect(quoted).toContain(`"^say 'hi'"`);
  });

  it('AX5: export then import keeps texts, sides and bowing; the rehearsal mark comes back as a text above the first note; a marked measure rest stays a rest', () => {
    const { score, issues } = importAbc(exportAbc(marked()));
    const ev = flat(score);
    expect(ev[0].texts).toEqual([mark('dolce'), mark('poco a poco cresc.', { placement: 'below' })]);
    expect(ev[2].texts).toEqual([mark('pizz.', { style: 'technique' })]);
    expect((ev as NoteEvent[]).map((e) => e.bowing)).toEqual([undefined, 'down', 'up', undefined, undefined]);
    expect(ev[4].kind).toBe('rest');
    expect(ev[4].texts).toEqual([mark('B'), mark('rit.')]);
    expect(issues.map((i) => i.code)).toEqual([]);
  });
});
