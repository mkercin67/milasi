// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * M7d-5 extra acceptance: Hoffstetter "Serenade" (flute melody), pick-up measure and mm. 1-8. Literal numbers on purpose.
 */
import { describe, expect, it } from 'vitest';
import type { Score, ScoreEvent } from '../../src/core/model';
import { validateScore } from '../../src/core/validate';
import { deserializeScore, serializeScore } from '../../src/io/json';
import { layoutScore } from '../../src/layout/layoutScore';
import { pageLayoutOptions, paginate } from '../../src/layout/paginate';
import { buildSchedule } from '../../src/playback/schedule';
import { buildHoffstetterSerenadeMm0to8 } from '../fixtures/hoffstetterSerenadeMm0to8';

const name = (e: ScoreEvent): string =>
  e.kind === 'note' ? e.pitches.map((p) => `${p.step}${p.octave}`).join('+') + `/${e.duration}` : `r/${e.duration}`;
const events = (score: Score, measure: number): ScoreEvent[] =>
  score.parts[0].staves[0].measures[score.measures[measure].id].voices[0].events;

describe('M7d-5 acceptance: Hoffstetter Serenade, pick-up and mm. 1-8', () => {
  it('SE1: a flute part, a 960-tick pick-up and eight full 4/4 measures, no key signature', () => {
    const score = buildHoffstetterSerenadeMm0to8();
    expect(validateScore(score).filter((i) => i.severity === 'error')).toEqual([]);
    expect(score.parts).toHaveLength(1);
    expect(score.parts[0].name).toBe('Flute');
    expect(score.measures).toHaveLength(9);
    expect(score.measures[0].actualTicks).toBe(960);
    expect(events(score, 0).reduce((t, e) => t + e.duration, 0)).toBe(960);
    for (let m = 1; m < 9; m++) expect(events(score, m).reduce((t, e) => t + e.duration, 0)).toBe(3840);
    expect(score.measures[0].keySig).toBe(0);
  });

  it('SE2: the notes match the edition', () => {
    const score = buildHoffstetterSerenadeMm0to8();
    expect(events(score, 0).map(name)).toEqual(['E5/720', 'F5/240']);
    expect(events(score, 1).map(name)).toEqual(['G5/480', 'E5/480', 'C5/1920', 'G5/480', 'E5/480']);
    expect(events(score, 4).map(name)).toEqual(['B4/480', 'C5/480', 'G4/1920', 'G5/720', 'G5/240']);
    expect(events(score, 6).map(name)).toEqual(['B4/960', 'C5/960', 'r/960', 'E5/720', 'F5/240']);
  });

  it('SE3: 16 slurs and one diminuendo from B4 to C5 in m. 6', () => {
    const score = buildHoffstetterSerenadeMm0to8();
    const st = score.parts[0].staves[0];
    expect(st.slurs).toHaveLength(16);
    expect(st.hairpins?.map((h) => h.type)).toEqual(['diminuendo']);
    expect(st.hairpins?.[0].startEventId).toBe(events(score, 6)[0].id);
    expect(st.hairpins?.[0].endEventId).toBe(events(score, 6)[1].id);
  });

  it('SE4: finite layout, JSON round trip equal, playback 16.5 s at 120 with 48 notes, one A4 page', () => {
    const score = buildHoffstetterSerenadeMm0to8();
    for (const i of layoutScore(score, { width: 90 }).systems.flatMap((s) => s.items)) {
      for (const v of Object.values(i as unknown as Record<string, unknown>)) {
        if (typeof v === 'number') expect(Number.isFinite(v)).toBe(true);
      }
    }
    expect(deserializeScore(serializeScore(score, 2))).toEqual(score);
    const sched = buildSchedule(score);
    expect(sched.totalSeconds).toBeCloseTo(16.5, 6);
    expect(sched.notes).toHaveLength(48);
    expect(paginate(layoutScore(score, pageLayoutOptions(score)), score)).toHaveLength(1);
  });
});
