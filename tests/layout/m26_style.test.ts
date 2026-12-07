// SPDX-License-Identifier: GPL-3.0-or-later
// M26: style settings (room of the notes, typeface of the texts). See docs/design/m26-style.md.
import { describe, expect, it } from 'vitest';
import { createEmptyScore, createNote, createPitch } from '../../src/core/factory';
import type { Score } from '../../src/core/model';
import { setNoteSpacing, setTextFont } from '../../src/core/structureCommands';
import { validateScore } from '../../src/core/validate';
import { deserializeScore, serializeScore } from '../../src/io/json';
import { layoutScore } from '../../src/layout/layoutScore';
import { layoutSingleMeasure } from '../../src/layout/measureLayout';

function music(measures = 1): Score {
  const score = structuredClone(createEmptyScore({ measures }));
  const staff = score.parts[0].staves[0];
  for (const m of score.measures) {
    staff.measures[m.id].voices[0].events = (['C', 'D', 'E', 'F'] as const).map((step) =>
      createNote({ pitches: [createPitch(step, 5, 0)], baseType: 'quarter' })
    );
  }
  return score;
}
const widthWith = (score: Score, spacing: number): number => {
  const staff = score.parts[0].staves[0];
  const m = score.measures[0];
  return layoutSingleMeasure(staff.measures[m.id], m, staff.clef, true, true, undefined, undefined, undefined, 'beat', undefined, undefined, 'aeu', false, spacing).naturalWidth;
};
const textFonts = (score: Score): Set<string> => {
  const res = layoutScore(score, { width: 90 });
  return new Set(res.systems.flatMap((s) => s.items).filter((i) => i.kind === 'text' && i.fontFamily).map((i) => i.fontFamily!));
};

describe('M26: style settings', () => {
  it('ST1: the room factor makes a measure narrower or wider', () => {
    const score = music();
    const [tight, normal, wide] = [0.85, 1, 1.25].map((f) => widthWith(score, f));
    expect(tight).toBeLessThan(normal);
    expect(wide).toBeGreaterThan(normal);
  });

  it('ST2: the setting reaches the layout: wide notes need more systems than tight notes', () => {
    const score = music(12);
    const count = (v: 'tight' | 'wide' | undefined) => layoutScore(setNoteSpacing(v).apply(score), { width: 70 }).systems.length;
    expect(count('tight')).toBeLessThanOrEqual(count(undefined));
    expect(count('wide')).toBeGreaterThan(count('tight'));
  });

  it('ST3: the sans-serif setting changes every serif text and leaves the serif layout alone', () => {
    const score = music();
    score.meta.title = 'Title';
    score.measures[0].tempo = { bpm: 100, beatUnit: 1, tempoText: 'Allegro' };
    const serif = textFonts(score);
    expect([...serif].some((f) => f.includes('Times'))).toBe(true);
    const sans = textFonts(setTextFont('sans').apply(score));
    expect([...sans].some((f) => f.includes('sans-serif'))).toBe(true);
    expect([...sans].some((f) => f.includes('Times'))).toBe(false);
    // the cached layout items are shared: a later serif layout is still serif
    expect([...textFonts(score)].some((f) => f.includes('Times'))).toBe(true);
  });

  it('ST4: the sans-serif result keeps the same items in the system and in its staff', () => {
    const base = music();
    base.measures[0].tempo = { bpm: 90, beatUnit: 1, tempoText: 'Andante' };
    const score = setTextFont('sans').apply(base);
    const res = layoutScore(score, { width: 90 });
    const sys = res.systems[0];
    const inSystem = sys.items.find((i) => i.id.startsWith('tempo-text'));
    expect(inSystem?.fontFamily).toContain('sans-serif');
    expect(res.items.length).toBe(res.systems.flatMap((s) => s.items).length);
  });

  it('ST5: the commands set, clear and leave an equal value alone', () => {
    const score = createEmptyScore({ measures: 1 });
    const wide = setNoteSpacing('wide').apply(score);
    expect(wide.layoutSettings?.noteSpacing).toBe('wide');
    expect(setNoteSpacing('wide').apply(wide)).toBe(wide);
    const back = setNoteSpacing(undefined).apply(wide);
    expect(back.layoutSettings).toBeUndefined();
    const both = setTextFont('sans').apply(wide);
    expect(both.layoutSettings).toEqual({ noteSpacing: 'wide', textFont: 'sans' });
    expect(setNoteSpacing(undefined).apply(both).layoutSettings).toEqual({ textFont: 'sans' });
  });

  it('ST6: bad values are errors and good values survive JSON', () => {
    const score = setTextFont('sans').apply(setNoteSpacing('tight').apply(createEmptyScore({ measures: 1 })));
    const back = deserializeScore(serializeScore(score));
    expect(back.layoutSettings).toEqual({ noteSpacing: 'tight', textFont: 'sans' });
    expect(validateScore(back).filter((p) => p.severity === 'error')).toEqual([]);
    const bad = structuredClone(score) as Score;
    (bad.layoutSettings as Record<string, unknown>).noteSpacing = 'huge';
    (bad.layoutSettings as Record<string, unknown>).textFont = 'comic';
    const codes = validateScore(bad).map((p) => p.code);
    expect(codes).toContain('invalid-note-spacing');
    expect(codes).toContain('invalid-text-font');
  });
});
