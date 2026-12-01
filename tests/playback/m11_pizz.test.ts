// SPDX-License-Identifier: GPL-3.0-or-later
// M11-3: the text marks "pizz." and "arco" change how string notes are played.
import { describe, expect, it } from 'vitest';
import { createEmptyScore, createNote, createPitch, createRest } from '../../src/core/factory';
import type { NoteEvent, Score, TextMark } from '../../src/core/model';
import { FakeEngine } from '../../src/playback/fakeEngine';
import { Player } from '../../src/playback/player';
import { buildSchedule, pluckedAfterTexts } from '../../src/playback/schedule';

const mark = (text: string): TextMark => ({ text, style: 'technique', placement: 'above' });

/** One 4/4 bar of four quarter notes for `instrument`; `texts` maps a note index to its text marks. */
function build(instrument: string, texts: Record<number, string[]> = {}): { score: Score; notes: NoteEvent[] } {
  const score = createEmptyScore({ numMeasures: 1 });
  score.parts[0].instrument = instrument;
  const notes = [0, 1, 2, 3].map(() => createNote({ pitches: [createPitch('C', 4, 0)], baseType: 'quarter' }));
  for (const [i, list] of Object.entries(texts)) notes[Number(i)].texts = list.map(mark);
  score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = notes;
  return { score, notes };
}
const styles = (score: Score): Array<string | undefined> => buildSchedule(score).notes.map((n) => n.style);

describe('M11-3: pizzicato and arco', () => {
  it('PB24: pizz. and arco are recognised whatever the case or the final full stop; other text changes nothing', () => {
    expect(pluckedAfterTexts([{ text: 'pizz.' }], false)).toBe(true);
    expect(pluckedAfterTexts([{ text: 'Pizz' }], false)).toBe(true);
    expect(pluckedAfterTexts([{ text: ' ARCO. ' }], true)).toBe(false);
    expect(pluckedAfterTexts([{ text: 'dolce' }], true)).toBe(true);
    expect(pluckedAfterTexts([{ text: 'dolce' }], false)).toBe(false);
    expect(pluckedAfterTexts(undefined, true)).toBe(true);
    expect(pluckedAfterTexts([{ text: 'arco' }, { text: 'pizz.' }], false)).toBe(true);
  });

  it('PB25: notes from pizz. on are plucked until arco', () => {
    const { score } = build('cello', { 1: ['pizz.'], 3: ['arco'] });
    expect(styles(score)).toEqual([undefined, 'plucked', 'plucked', undefined]);
  });

  it('PB26: the style carries over the bar line and over a rest', () => {
    const score = createEmptyScore({ numMeasures: 2 });
    score.parts[0].instrument = 'violin';
    const rest = createRest({ baseType: 'quarter' });
    rest.texts = [mark('pizz.')];
    const first = [createNote({ pitches: [createPitch('C', 4, 0)], baseType: 'quarter' }), rest];
    const second = createNote({ pitches: [createPitch('D', 4, 0)], baseType: 'whole' });
    const m0 = score.measures[0].id;
    score.parts[0].staves[0].measures[m0].voices[0].events = [...first, createNote({ pitches: [createPitch('E', 4, 0)], baseType: 'half' })];
    score.parts[0].staves[0].measures[score.measures[1].id].voices[0].events = [second];
    expect(styles(score)).toEqual([undefined, 'plucked', 'plucked']);
  });

  it('PB27: only string instruments change: a flute with the same text plays as written', () => {
    const { score } = build('flute', { 0: ['pizz.'] });
    expect(styles(score)).toEqual([undefined, undefined, undefined, undefined]);
  });

  it('PB28: ornament notes and grace-free notes of a plucked passage are all plucked', () => {
    const { score, notes } = build('violin', { 0: ['pizz.'] });
    notes[1].ornament = 'trill';
    const sched = buildSchedule(score);
    const inTrill = sched.notes.filter((n) => n.eventId === notes[1].id);
    expect(inTrill.length).toBeGreaterThan(2);
    expect(inTrill.every((n) => n.style === 'plucked')).toBe(true);
  });

  it('PB29: a score without pizz. has no style on any note (schedule objects are unchanged)', () => {
    const { score } = build('violin');
    for (const n of buildSchedule(score).notes) expect('style' in n).toBe(false);
  });

  it('PB30: the player hands the style on to the engine', async () => {
    const { score } = build('cello', { 2: ['pizz.'] });
    const engine = new FakeEngine({ manualClock: true });
    const player = new Player(score, engine);
    await player.play();
    engine.advanceTime(0.1);
    player.tick();
    const logs = engine.logs.map((l) => l.note.style);
    expect(logs.length).toBeGreaterThan(0);
    expect(logs).toEqual(logs.map((_, i) => (i >= 2 ? 'plucked' : undefined)).slice(0, logs.length));
  });
});
