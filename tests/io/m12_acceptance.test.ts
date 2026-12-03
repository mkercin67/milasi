// SPDX-License-Identifier: GPL-3.0-or-later
// M12-6: acceptance of chord symbols and fingering. A small original lead-sheet phrase for piano carries four chord symbols
// and the fingers of both hands; all of it reaches the layout, the print renderer, MusicXML and ABC, and playback ignores it.
import { describe, expect, it } from 'vitest';
import { formatChordSymbol } from '../../src/core/chordSymbol';
import type { NoteEvent, Score, ScoreEvent } from '../../src/core/model';
import { validateScore } from '../../src/core/validate';
import { exportAbc } from '../../src/io/abc/export';
import { importAbc } from '../../src/io/abc/import';
import { exportMusicXml } from '../../src/io/musicxml/export';
import { importMusicXml } from '../../src/io/musicxml/import';
import { layoutScore } from '../../src/layout/layoutScore';
import { buildSchedule } from '../../src/playback/schedule';
import { renderSvgToString } from '../../src/render/renderSvg';
import { buildLeadSheetPhrase, LEAD_LEFT_FINGERS, LEAD_RIGHT_FINGERS } from '../fixtures/chordsFingeringOriginal';

const staffEvents = (s: Score, staff: number): ScoreEvent[] => s.measures.flatMap((m) => s.parts[0].staves[staff].measures[m.id].voices[0].events);
const symbols = (s: Score): string[] => staffEvents(s, 0).flatMap((e) => (e.chordSymbol ? [formatChordSymbol(e.chordSymbol)] : []));
const fingers = (s: Score, staff: number): Array<Array<number | undefined>> => (staffEvents(s, staff) as NoteEvent[]).map((e) => e.pitches.map((p) => p.fingering));

describe('M12-6: acceptance of chord symbols and fingering', () => {
  it('AA1: the phrase has the four chord symbols over the melody and a finger on every melody note and every chord tone', () => {
    const score = buildLeadSheetPhrase();
    expect(symbols(score)).toEqual(['D♯m', 'G♯m', 'Cmaj7', 'G7/B']);
    expect(fingers(score, 0).flat()).toEqual(LEAD_RIGHT_FINGERS.flat());
    expect(fingers(score, 1)).toEqual(LEAD_LEFT_FINGERS.map((f) => [...f]));
    expect(validateScore(score).filter((p) => p.severity === 'error')).toEqual([]);
  });

  it('AA2: the layout puts the four symbols on one row and a digit at every finger', () => {
    const items = layoutScore(buildLeadSheetPhrase(), { width: 400 }).systems.flatMap((x) => x.items);
    const chords = items.filter((i) => i.type === 'chord-symbol');
    expect(chords.map((i) => i.text)).toEqual(['D♯m', 'G♯m', 'Cmaj7', 'G7/B']);
    expect(new Set(chords.map((i) => i.y)).size).toBe(1);
    expect(items.filter((i) => i.type === 'finger')).toHaveLength(LEAD_RIGHT_FINGERS.flat().length + LEAD_LEFT_FINGERS.flat().length);
  });

  it('AA3: the print renderer (page view, PDF) draws the symbols and the digits', () => {
    const svg = renderSvgToString(layoutScore(buildLeadSheetPhrase(), { width: 400 }), { staffSpacePx: 10 });
    for (const word of ['D♯m', 'G♯m', 'Cmaj7', 'G7/B']) expect(svg).toContain(word);
    expect(svg).toContain('fingering');
  });

  it('AA4: MusicXML gives back every symbol and every finger, reports nothing, and a second export is identical', () => {
    const original = buildLeadSheetPhrase();
    const xml = exportMusicXml(original);
    const { score, issues } = importMusicXml(xml);
    expect(issues).toHaveLength(0);
    expect(symbols(score)).toEqual(symbols(original));
    expect(fingers(score, 0)).toEqual(fingers(original, 0));
    expect(fingers(score, 1)).toEqual(fingers(original, 1));
    expect(exportMusicXml(score)).toBe(xml);
  });

  it('AA5: ABC keeps the symbols and the melody fingers; of a chord only the finger of the top tone is written', () => {
    const original = buildLeadSheetPhrase();
    const abc = exportAbc(original);
    expect(abc).toContain('"D#m"');
    expect(abc).toContain('"G7/B"');
    const { score } = importAbc(abc);
    const allEvents = score.parts.flatMap((p) => p.staves.flatMap((st) => score.measures.flatMap((m) => st.measures[m.id].voices.flatMap((v) => v.events))));
    const back = allEvents.flatMap((e) => (e.chordSymbol ? [formatChordSymbol(e.chordSymbol)] : []));
    expect(back).toEqual(['D♯m', 'G♯m', 'Cmaj7', 'G7/B']);
    const melodyFingers = (allEvents as NoteEvent[]).filter((e) => e.pitches.length === 1).flatMap((e) => e.pitches[0].fingering ?? []);
    expect(melodyFingers).toEqual(LEAD_RIGHT_FINGERS.flat());
    const chordFingers = (allEvents as NoteEvent[]).filter((e) => e.pitches.length > 1).map((e) => e.pitches.map((p) => p.fingering));
    expect(chordFingers).toEqual(LEAD_LEFT_FINGERS.map((f) => [undefined, f[1]]));
  });

  it('AA6: playback ignores chord symbols and fingering', () => {
    const marked = buildLeadSheetPhrase();
    const plain = structuredClone(marked);
    for (const staff of plain.parts[0].staves) {
      for (const m of plain.measures) {
        for (const v of staff.measures[m.id].voices) {
          for (const e of v.events) {
            delete e.chordSymbol;
            if (e.kind === 'note') for (const p of e.pitches) delete p.fingering;
          }
        }
      }
    }
    const strip = (s: Score) => buildSchedule(s).notes.map((n) => [n.startSeconds, n.durationSeconds, n.midi]);
    expect(strip(marked)).toEqual(strip(plain));
    expect(strip(marked).length).toBeGreaterThan(10);
  });
});
