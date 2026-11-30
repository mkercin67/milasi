// SPDX-License-Identifier: GPL-3.0-or-later
// M9b-7: acceptance: a B-flat clarinet over a piano, through layout, playback, MIDI and MusicXML.
import { describe, expect, it } from 'vitest';
import type { Score } from '../../src/core/model';
import { validateScore } from '../../src/core/validate';
import { exportMusicXml } from '../../src/io/musicxml/export';
import { importMusicXml } from '../../src/io/musicxml/import';
import { layoutScore } from '../../src/layout/layoutScore';
import { exportMidi } from '../../src/playback/midiExport';
import { buildSchedule } from '../../src/playback/schedule';
import { buildClarinetPianoPhrase, PHRASE_CLARINET_SOUNDING_KEYS } from '../fixtures/clarinetPianoOriginal';

/** Pitches by part, staff, measure and event: what must survive a round trip. */
const notes = (score: Score): string[][][][] =>
  score.parts.map((p) =>
    p.staves.map((s) =>
      score.measures.map((m) =>
        (s.measures[m.id]?.voices[0]?.events ?? []).map((e) =>
          e.kind === 'note' ? e.pitches.map((x) => `${x.step}${x.alter}/${x.octave}`).join('+') + ':' + e.duration : 'rest'
        )
      )
    )
  );

describe('M9b-7: clarinet and piano acceptance', () => {
  it('AC1: the fixture is a valid score with the clarinet above the piano and the concert key in the measures', () => {
    const s = buildClarinetPianoPhrase();
    expect(validateScore(s).filter((x) => x.severity === 'error')).toEqual([]);
    expect(s.parts.map((p) => p.name)).toEqual(['Clarinet in B♭', 'Piano']);
    expect(s.parts[0].transposition).toEqual({ diatonic: -1, chromatic: -2 });
    expect(s.measures.every((m) => m.keySig === -2)).toBe(true);
  });

  it('AC2: the layout shows no key signature on the clarinet staff and two flats on both piano staves', () => {
    const s = buildClarinetPianoPhrase();
    const sys = layoutScore(s).systems[0];
    const flats = (k: number): number => sys.items.filter((it) => it.id.includes('keysig-') && it.staffId === sys.staves[k].id).length;
    expect([flats(0), flats(1), flats(2)]).toEqual([0, 2, 2]);
  });

  it('AC3: playback and the MIDI file sound the clarinet a major second lower than written', () => {
    const s = buildClarinetPianoPhrase();
    const keys = buildSchedule(s)
      .notes.filter((n) => n.partId === s.parts[0].id)
      .map((n) => n.midi);
    expect(keys).toEqual([...PHRASE_CLARINET_SOUNDING_KEYS]);
    const bytes = Array.from(exportMidi(s));
    const ch = s.parts[0].midiChannel;
    const on = bytes.filter((b, i) => b === (0x90 | ch) && PHRASE_CLARINET_SOUNDING_KEYS.includes(bytes[i + 1]) && bytes[i + 2] > 0).length;
    expect(on).toBeGreaterThanOrEqual(PHRASE_CLARINET_SOUNDING_KEYS.length);
  });

  it('AC4: MusicXML writes the clarinet in C major with <transpose> and reads back the same score', () => {
    const s = buildClarinetPianoPhrase();
    const xml = exportMusicXml(s);
    expect(xml).toContain('<chromatic>-2</chromatic>');
    const back = importMusicXml(xml);
    expect(back.issues).toEqual([]);
    expect(notes(back.score)).toEqual(notes(s));
    expect(back.score.measures.map((m) => m.keySig)).toEqual([-2, -2, -2, -2]);
    expect(back.score.parts[0].transposition).toEqual(s.parts[0].transposition);
  });
});
