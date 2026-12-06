// SPDX-License-Identifier: GPL-3.0-or-later
// M22: arpeggio signs, glissando lines and trill extension lines. See docs/design/m22-line-marks.md.
import { describe, expect, it } from 'vitest';
import { deleteEvent } from '../../src/core/commands';
import { createEmptyScore, createNote, createPitch } from '../../src/core/factory';
import { toggleArpeggio, toggleGlissando, toggleTrillLine } from '../../src/core/lineMarks';
import type { NoteEvent, Score } from '../../src/core/model';
import { validateScore } from '../../src/core/validate';
import { deserializeScore, serializeScore } from '../../src/io/json';
import { layoutLineMarks } from '../../src/layout/lineMarkLayout';
import { layoutScore } from '../../src/layout/layoutScore';
import { buildSchedule } from '../../src/playback/schedule';

/** One measure: a C major chord, then three single notes (D5, E5, F5), all quarters. */
function sample(): Score {
  const score = structuredClone(createEmptyScore({ measures: 1 }));
  const staff = score.parts[0].staves[0];
  staff.measures[score.measures[0].id].voices[0].events = [
    createNote({ pitches: [createPitch('C', 4, 0), createPitch('E', 4, 0), createPitch('G', 4, 0)], baseType: 'quarter' }),
    createNote({ pitches: [createPitch('D', 5, 0)], baseType: 'quarter' }),
    createNote({ pitches: [createPitch('E', 5, 0)], baseType: 'quarter' }),
    createNote({ pitches: [createPitch('F', 5, 0)], baseType: 'quarter' }),
  ];
  return score;
}
const evs = (s: Score) => s.parts[0].staves[0].measures[s.measures[0].id].voices[0].events as NoteEvent[];
const marks = (s: Score) => layoutLineMarks(s, layoutScore(s, { width: 900 }));

describe('M22: arpeggio, glissando and trill line', () => {
  it('AR1: the arpeggio command sets, replaces and removes the sign; single notes are skipped', () => {
    const score = sample();
    const ids = evs(score).slice(0, 2).map((e) => e.id);
    let s = toggleArpeggio(ids[0], 'roll').apply(score);
    expect(evs(s)[0].arpeggio).toBe('roll');
    s = toggleArpeggio(ids[0], 'up').apply(s);
    expect(evs(s)[0].arpeggio).toBe('up');
    s = toggleArpeggio(ids[0], 'up').apply(s);
    expect(evs(s)[0].arpeggio).toBeUndefined();
    expect(toggleArpeggio(ids[1], 'roll').apply(score)).toBe(score);
  });

  it('AR2: an arpeggio is drawn left of the chord, with an arrow for up and down', () => {
    const base = sample();
    const id = evs(base)[0].id;
    const roll = marks(toggleArpeggio(id, 'roll').apply(base));
    const up = marks(toggleArpeggio(id, 'up').apply(base));
    expect(roll.map((m) => m.id)).toEqual([`arpeggio-${id}`]);
    expect((roll[0].d.match(/M/g) ?? []).length).toBe(1);
    expect((up[0].d.match(/M/g) ?? []).length).toBe(2);
    expect(marks(base)).toHaveLength(0);
  });

  it('AR3: playback rolls the chord from the bottom; down rolls from the top; no sign, no roll', () => {
    const start = (s: Score) => buildSchedule(s, {}).notes.filter((n) => n.startSeconds < 0.2).sort((a, b) => a.midi - b.midi).map((n) => n.startSeconds);
    const base = sample();
    const id = evs(base)[0].id;
    const plain = start(base);
    expect(new Set(plain.map((t) => t.toFixed(4))).size).toBe(1);
    const up = start(toggleArpeggio(id, 'up').apply(base));
    expect(up[0]).toBeLessThan(up[1]);
    expect(up[1]).toBeLessThan(up[2]);
    const down = start(toggleArpeggio(id, 'down').apply(base));
    expect(down[0]).toBeGreaterThan(down[1]);
    expect(down[1]).toBeGreaterThan(down[2]);
  });

  it('GL1: a glissando runs to the next note; the last note of the voice draws none', () => {
    const base = sample();
    const e = evs(base);
    expect(marks(toggleGlissando(e[1].id, 'straight').apply(base)).map((m) => m.id)).toEqual([`glissando-${e[1].id}`]);
    expect(marks(toggleGlissando(e[3].id, 'straight').apply(base))).toHaveLength(0);
    const wavy = marks(toggleGlissando(e[1].id, 'wavy').apply(base))[0].d;
    const straight = marks(toggleGlissando(e[1].id, 'straight').apply(base))[0].d;
    expect(wavy.length).toBeGreaterThan(0);
    expect(wavy).not.toBe(straight);
    const off = toggleGlissando(e[1].id, 'straight').apply(toggleGlissando(e[1].id, 'straight').apply(base));
    expect(evs(off)[1].glissando).toBeUndefined();
  });

  it('TL1: a trill line puts the trill sign on the first note and draws a wave; pressing again removes the line only', () => {
    const base = sample();
    const e = evs(base);
    const sel = { kind: 'range' as const, staffId: base.parts[0].staves[0].id, voiceIndex: 1 as const, anchorId: e[1].id, focusId: e[3].id };
    const s = toggleTrillLine(sel).apply(base);
    expect(evs(s)[1].ornament).toBe('trill');
    expect(s.parts[0].staves[0].trillLines).toHaveLength(1);
    expect(marks(s).map((m) => m.id)).toEqual([`trillline-${s.parts[0].staves[0].trillLines![0].id}`]);
    const off = toggleTrillLine(sel).apply(s);
    expect(off.parts[0].staves[0].trillLines).toBeUndefined();
    expect(evs(off)[1].ornament).toBe('trill');
  });

  it('TL2: deleting an end event of a trill line removes the line', () => {
    const base = sample();
    const e = evs(base);
    const sel = { kind: 'range' as const, staffId: base.parts[0].staves[0].id, voiceIndex: 1 as const, anchorId: e[1].id, focusId: e[3].id };
    const s = deleteEvent(e[3].id).apply(toggleTrillLine(sel).apply(base));
    expect(s.parts[0].staves[0].trillLines ?? []).toHaveLength(0);
  });

  it('VL1: the marks survive JSON; wrong values and broken trill lines are errors', () => {
    const base = sample();
    const e = evs(base);
    let s = toggleArpeggio(e[0].id, 'down').apply(base);
    s = toggleGlissando(e[1].id, 'wavy').apply(s);
    const sel = { kind: 'range' as const, staffId: s.parts[0].staves[0].id, voiceIndex: 1 as const, anchorId: e[1].id, focusId: e[3].id };
    s = toggleTrillLine(sel).apply(s);
    const back = deserializeScore(serializeScore(s));
    expect(evs(back)[0].arpeggio).toBe('down');
    expect(evs(back)[1].glissando).toBe('wavy');
    expect(back.parts[0].staves[0].trillLines).toHaveLength(1);
    expect(validateScore(back).filter((p) => p.severity === 'error')).toEqual([]);
    const bad = structuredClone(back);
    (evs(bad)[1] as { arpeggio?: unknown }).arpeggio = 'roll';
    (evs(bad)[2] as { glissando?: unknown }).glissando = 'zigzag';
    bad.parts[0].staves[0].trillLines![0].endEventId = 'gone';
    const codes = validateScore(bad).map((p) => p.code);
    expect(codes).toEqual(expect.arrayContaining(['invalid-arpeggio', 'invalid-glissando', 'trill-line-missing-event']));
  });
});
