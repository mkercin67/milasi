// SPDX-License-Identifier: GPL-3.0-or-later
// M15-6: acceptance of the Turkish koma work. An original Rast phrase (key signature with a koma flat and a sharp, no
// accidental on any note) is drawn, saved, exchanged through MusicXML and played with the koma pitch.
import { describe, expect, it } from 'vitest';
import { validateScore } from '../../src/core/validate';
import { deserializeScore, serializeScore } from '../../src/io/json';
import { exportMusicXml } from '../../src/io/musicxml/export';
import { importMusicXml } from '../../src/io/musicxml/import';
import { layoutScore } from '../../src/layout/layoutScore';
import { exportMidi } from '../../src/playback/midiExport';
import { buildSchedule } from '../../src/playback/schedule';
import { KOMA_SEMITONES, sameAlter } from '../../src/turkish/koma';
import { MAKAM_KEYS } from '../../src/turkish/makamKeys';
import { RAST_PHRASE_NAMES, buildRastPhrase, rastNotes } from '../fixtures/rastOrnekOriginal';

const RAST = MAKAM_KEYS[0].keyAlters;
const names = (notes: ReturnType<typeof rastNotes>): string[] => notes.map((n) => `${n.pitches[0].step}${n.pitches[0].octave}`);

describe('M15-6: acceptance of the Rast phrase', () => {
  it('RA1: the phrase is valid, has the Rast key signature in every measure and every B is a koma flat, every F a sharp', () => {
    const score = buildRastPhrase();
    expect(validateScore(score).filter((p) => p.severity === 'error')).toEqual([]);
    expect(score.measures.map((m) => m.keyAlters)).toEqual([RAST, RAST, RAST, RAST]);
    const notes = rastNotes(score);
    expect(names(notes)).toEqual([...RAST_PHRASE_NAMES]);
    for (const n of notes) {
      const p = n.pitches[0];
      if (p.step === 'B') expect(sameAlter(p.alter, -KOMA_SEMITONES)).toBe(true);
      else if (p.step === 'F') expect(p.alter).toBe(1);
      else expect(p.alter).toBe(0);
    }
  });

  it('RA2: the layout draws the koma flat and the sharp once in the key signature and no accidental on any note', () => {
    const items = layoutScore(buildRastPhrase(), { width: 900 }).systems[0].items.filter((it) => it.kind === 'glyph' && (it.glyph ?? '').startsWith('accidental'));
    expect(items.filter((it) => !it.eventId).map((it) => it.glyph)).toEqual(['accidentalKomaFlat', 'accidentalSharp']);
    expect(items.filter((it) => it.eventId)).toEqual([]);
  });

  it('RA3: the JSON file and MusicXML bring back the same pitches and the same key signature', () => {
    const score = buildRastPhrase();
    const fromJson = deserializeScore(serializeScore(score));
    expect(fromJson.measures.map((m) => m.keyAlters)).toEqual([RAST, RAST, RAST, RAST]);
    expect(rastNotes(fromJson).map((n) => n.pitches[0].alter)).toEqual(rastNotes(score).map((n) => n.pitches[0].alter));

    const back = importMusicXml(exportMusicXml(score));
    expect(names(rastNotes(back.score))).toEqual([...RAST_PHRASE_NAMES]);
    rastNotes(back.score).forEach((n, i) => expect(sameAlter(n.pitches[0].alter, rastNotes(score)[i].pitches[0].alter)).toBe(true));
    expect(back.score.measures.every((m) => m.keyAlters !== undefined && sameAlter(m.keyAlters.B ?? 0, -KOMA_SEMITONES) && m.keyAlters.F === 1)).toBe(true);
    // the only report is the note that a half-step key value is read as one koma
    // and the hint that the plain sharp and flat are a semitone while no AEU tuning is set (M15-8)
    expect(back.issues.every((i) => i.code === 'koma-interpretation' || i.code === 'tuning-hint')).toBe(true);
  });

  it('RA4: the koma flat B sounds 22 cents below B, the other notes are in tune, and the MIDI file carries the bend', () => {
    const score = buildRastPhrase();
    const sched = buildSchedule(score).notes;
    const byMidi = sched.map((n) => [n.midi, n.detuneCents ?? 0]);
    // B4 is MIDI 71; a koma flat is 22 cents lower: the schedule says key 70 plus 78 cents (the pitch is rounded down),
    // which the sound engine plays as key 71 bent 22 cents down
    expect(byMidi.some(([m, d]) => m === 70 && d === 78)).toBe(true);
    expect(byMidi.filter(([, d]) => d !== 0 && d !== 78)).toEqual([]);
    const bytes = exportMidi(score);
    let bends = 0;
    for (let i = 0; i < bytes.length; i++) if ((bytes[i] & 0xf0) === 0xe0) bends++;
    expect(bends).toBeGreaterThan(0);
  });
});
