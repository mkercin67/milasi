// SPDX-License-Identifier: GPL-3.0-or-later
// M15-7e: acceptance of the folk sign set. An original phrase (folk key signature B flat with 2 komas, one F with a
// 3-koma sharp) is drawn with digits, saved, exchanged through MusicXML and played with the koma pitches.
import { describe, expect, it } from 'vitest';
import { validateScore } from '../../src/core/validate';
import { deserializeScore, serializeScore } from '../../src/io/json';
import { exportMusicXml } from '../../src/io/musicxml/export';
import { importMusicXml } from '../../src/io/musicxml/import';
import { layoutScore } from '../../src/layout/layoutScore';
import { pitchToMidi } from '../../src/playback/pitch';
import { komaToAlter, sameAlter } from '../../src/turkish/koma';
import { FOLK_KEY, FOLK_PHRASE_NAMES, buildFolkPhrase, folkNotes } from '../fixtures/halkOrnekOriginal';

const names = (notes: ReturnType<typeof folkNotes>): string[] => notes.map((n) => `${n.pitches[0].step}${n.pitches[0].octave}`);

describe('M15-7e: acceptance of the folk phrase', () => {
  it('HA1: the phrase is valid, folk, has the folk key signature everywhere, and only one F carries a 3-koma sharp', () => {
    const score = buildFolkPhrase();
    expect(validateScore(score).filter((p) => p.severity === 'error')).toEqual([]);
    expect(score.meta.signSet).toBe('folk');
    expect(score.measures.every((m) => m.keyAlters !== undefined && sameAlter(m.keyAlters.B ?? 0, FOLK_KEY.B))).toBe(true);
    const notes = folkNotes(score);
    expect(names(notes)).toEqual([...FOLK_PHRASE_NAMES]);
    const sharp = notes.filter((n) => sameAlter(n.pitches[0].alter, komaToAlter(3)));
    expect(sharp.map((n) => n.pitches[0].step)).toEqual(['F']);
    for (const n of notes.filter((x) => x.pitches[0].step === 'B')) expect(sameAlter(n.pitches[0].alter, FOLK_KEY.B)).toBe(true);
  });

  it('HA2: the layout draws the flat with a 2 in the key signature, one sharp with a 3 on the F, and no sign on any B', () => {
    const list = layoutScore(buildFolkPhrase(), { width: 900 }).systems[0].items;
    const acc = list.filter((it) => it.kind === 'glyph' && (it.glyph ?? '').startsWith('accidental'));
    const dig = list.filter((it) => it.kind === 'glyph' && /^timeSig\d$/.test(it.glyph ?? '') && it.glyphScale !== undefined);
    expect(acc.filter((it) => !it.eventId).map((it) => it.glyph)).toEqual(['accidentalFlat']);
    expect(dig.filter((it) => !it.eventId).map((it) => it.glyph)).toEqual(['timeSig2']);
    expect(acc.filter((it) => it.eventId).map((it) => it.glyph)).toEqual(['accidentalSharp']);
    expect(dig.filter((it) => it.eventId).map((it) => it.glyph)).toEqual(['timeSig3']);
  });

  it('HA3: the JSON file and MusicXML bring back the same pitches, the key signature and the sign set', () => {
    const score = buildFolkPhrase();
    const fromJson = deserializeScore(serializeScore(score));
    expect(fromJson.meta.signSet).toBe('folk');
    expect(folkNotes(fromJson).map((n) => n.pitches[0].alter)).toEqual(folkNotes(score).map((n) => n.pitches[0].alter));

    const back = importMusicXml(exportMusicXml(score));
    expect(back.score.meta.signSet).toBe('folk');
    expect(names(folkNotes(back.score))).toEqual([...FOLK_PHRASE_NAMES]);
    folkNotes(back.score).forEach((n, i) => expect(sameAlter(n.pitches[0].alter, folkNotes(score)[i].pitches[0].alter)).toBe(true));
    expect(back.score.measures.every((m) => m.keyAlters !== undefined && sameAlter(m.keyAlters.B ?? 0, FOLK_KEY.B))).toBe(true);
    expect(back.issues.map((i) => i.code).filter((c) => c === 'alter-rounded' || c === 'sign-set-detected')).toEqual([]);
  });

  it('HA4: the koma pitches are played: B is 2 komas below B (key 70, +56 cents) and the F sharp 3 komas up (key 77, +67 cents)', () => {
    const notes = folkNotes(buildFolkPhrase());
    const b = notes.find((n) => n.pitches[0].step === 'B')!.pitches[0];
    const f = notes.find((n) => n.pitches[0].step === 'F')!.pitches[0];
    expect(pitchToMidi(b)).toEqual({ midi: 70, detuneCents: 56 });
    expect(pitchToMidi(f)).toEqual({ midi: 77, detuneCents: 67 });
  });
});
