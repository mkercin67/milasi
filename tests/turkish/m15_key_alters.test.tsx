// SPDX-License-Identifier: GPL-3.0-or-later
// M15-5: custom key signatures (makam signatures): model, drawing, entry, MusicXML and the key dialog.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { getKeySignatureAlter } from '../../src/core/pitch';
import { createEmptyScore, createNote, createPitch } from '../../src/core/factory';
import { pitchFromLetter } from '../../src/core/input';
import type { NoteEvent, Score } from '../../src/core/model';
import { setKeyAlters, setKeySignature } from '../../src/core/structureCommands';
import { staffKeyAlters } from '../../src/core/transposition';
import { validateScore } from '../../src/core/validate';
import { exportMusicXml } from '../../src/io/musicxml/export';
import { importMusicXml } from '../../src/io/musicxml/import';
import { MeasureAccidentalTracker } from '../../src/layout/accidentals';
import { layoutScore } from '../../src/layout/layoutScore';
import { yToStaffPosition } from '../../src/layout/pitch';
import { neighbourPitch } from '../../src/playback/ornamentNotes';
import { KOMA_SEMITONES, komaToAlter, sameAlter } from '../../src/turkish/koma';
import { MAKAM_KEYS, makamIdFor } from '../../src/turkish/makamKeys';
import { KeySigModal } from '../../src/ui/app/modals/KeySigModal';
import { I18nProvider } from '../../src/ui/i18n';

const RAST = MAKAM_KEYS[0].keyAlters;
const TREBLE = { sign: 'G', line: 2 } as const;

function rastScore(): Score {
  const score = createEmptyScore({ numMeasures: 2 } as never);
  // The command result is frozen (immer); the tests below change it, so they get a plain copy.
  return structuredClone(setKeyAlters(score.measures[0].id, RAST, 'score').apply(score));
}

describe('M15-5 custom key signatures', () => {
  it('KA1: the Rast signature is B koma flat and F bakiye sharp, and the lookup uses it instead of the fifths', () => {
    expect(RAST.B).toBeCloseTo(-KOMA_SEMITONES, 6);
    expect(RAST.F).toBe(1);
    expect(getKeySignatureAlter('B', 3, RAST)).toBeCloseTo(-KOMA_SEMITONES, 6);
    expect(getKeySignatureAlter('C', 3, RAST)).toBe(0);
    expect(getKeySignatureAlter('F', 3)).toBe(1);
  });

  it('KA2: the key signature is drawn with a koma flat and a sharp, and the note B needs no sign of its own', () => {
    const score = rastScore();
    const m0 = score.measures[0];
    score.parts[0].staves[0].measures[m0.id].voices[0].events = [
      createNote({ pitches: [createPitch('B', 4, -KOMA_SEMITONES)], baseType: 'quarter' }),
    ];
    const items = layoutScore(score, { width: 400 }).systems[0].items.filter((it) => it.kind === 'glyph' && (it.glyph ?? '').startsWith('accidental'));
    const sig = items.filter((it) => !it.eventId).map((it) => it.glyph);
    expect(sig).toEqual(['accidentalKomaFlat', 'accidentalSharp']);
    expect(items.filter((it) => it.eventId)).toEqual([]);
  });

  it('KA3: the tracker asks for a natural on B when the signature has a koma flat there, and for no sign on F sharp', () => {
    const t = new MeasureAccidentalTracker(0, RAST);
    expect(t.processPitch(createPitch('F', 4, 1))).toBeNull();
    expect(t.processPitch(createPitch('B', 4, -KOMA_SEMITONES))).toBeNull();
    expect(t.processPitch(createPitch('B', 4, 0))).toBe('accidentalNatural');
    expect(t.processPitch(createPitch('C', 4, 0))).toBeNull();
  });

  it('KA4: typing a letter, clicking a staff position and an ornament neighbour take the signature', () => {
    const typed = pitchFromLetter('b', createPitch('C', 5, 0), TREBLE, 0, RAST);
    expect(sameAlter(typed.alter, komaToAlter(-1))).toBe(true);
    expect(yToStaffPosition(TREBLE, 3, 0, RAST).alter).toBe(yToStaffPosition(TREBLE, 3, 0, RAST).step === 'B' ? komaToAlter(-1) : yToStaffPosition(TREBLE, 3, 0, RAST).step === 'F' ? 1 : 0);
    const nb = neighbourPitch(createPitch('A', 4, 0), 1, 0, RAST);
    expect(nb.step).toBe('B');
    expect(sameAlter(nb.alter, komaToAlter(-1))).toBe(true);
  });

  it('KA5: setKeyAlters from here changes only the later measures; setKeySignature takes the custom signature away again', () => {
    const score = createEmptyScore({ numMeasures: 3 } as never);
    const from = setKeyAlters(score.measures[1].id, RAST, 'from-here').apply(score);
    expect(from.measures[0].keyAlters).toBeUndefined();
    expect(from.measures[1].keyAlters).toEqual(RAST);
    expect(from.measures[2].keyAlters).toEqual(RAST);
    expect(from.measures[1].keySig).toBe(0);
    expect(score.measures[1].keyAlters).toBeUndefined();
    const back = setKeySignature(from.measures[1].id, 2, 'score').apply(from);
    expect(back.measures.every((m) => m.keyAlters === undefined && m.keySig === 2)).toBe(true);
  });

  it('KA6: a transposing staff ignores the custom signature', () => {
    const score = rastScore();
    const staff = score.parts[0].staves[0];
    expect(staffKeyAlters(score, staff.id, score.measures[0].id)).toEqual(RAST);
    score.parts[0].transposition = { chromatic: 2, diatonic: 1 } as never;
    expect(staffKeyAlters(score, staff.id, score.measures[0].id)).toBeUndefined();
  });

  it('KA7: validation accepts a good signature and flags a bad one', () => {
    const score = rastScore();
    expect(validateScore(score).map((p) => p.code)).not.toContain('invalid-key-alters');
    score.measures[0].keyAlters = { H: 1 } as never;
    expect(validateScore(score).map((p) => p.code)).toContain('invalid-key-alters');
    score.measures[0].keyAlters = { B: 5 };
    expect(validateScore(score).map((p) => p.code)).toContain('invalid-key-alters');
  });

  it('KA8: MusicXML writes key-step and key-alter (one koma as -0.5) and reads them back as the same signature', () => {
    const xml = exportMusicXml(rastScore()).replace(/>\s+</g, '><');
    expect(xml).toContain('<key><key-step>F</key-step><key-alter>1</key-alter><key-step>B</key-step><key-alter>-0.5</key-alter></key>');
    const back = importMusicXml(xml);
    expect(back.score.measures[0].keyAlters).toBeDefined();
    expect(sameAlter(back.score.measures[0].keyAlters?.B ?? 0, komaToAlter(-1))).toBe(true);
    expect(back.score.measures[0].keyAlters?.F).toBe(1);
    expect(back.score.measures[1].keyAlters).toBeDefined();
    expect(back.issues.map((i) => i.code)).toContain('koma-interpretation');
  });

  it('KA9: a standard key is still written as fifths and a file without custom keys has no koma note', () => {
    const score = createEmptyScore({ numMeasures: 1 } as never);
    const xml = exportMusicXml(score);
    expect(xml).toContain('<fifths>');
    expect(xml).not.toContain('key-step');
    expect(importMusicXml(xml).issues.map((i) => i.code)).not.toContain('koma-interpretation');
  });

  it('KA10: the makam list names Rast and finds it again from a signature', () => {
    expect(MAKAM_KEYS.map((m) => m.id)).toEqual(['rast']);
    expect(makamIdFor(RAST)).toBe('rast');
    expect(makamIdFor(undefined)).toBe('');
    expect(makamIdFor({ B: -1 })).toBe('');
  });

  it('KA11: the key dialog shows the makam list only when the Turkish tools are on', () => {
    const render = (showMakams: boolean): string =>
      renderToStaticMarkup(
        <I18nProvider>
          <KeySigModal
            isOpen
            onClose={() => undefined}
            keySigInput={0}
            setKeySigInput={() => undefined}
            makamInput=""
            setMakamInput={() => undefined}
            showMakams={showMakams}
            keySigScope="from-here"
            setKeySigScope={() => undefined}
            onApply={() => undefined}
          />
        </I18nProvider>
      );
    expect(render(false)).not.toContain('keysig-makam-select');
    expect(render(true)).toContain('keysig-makam-select');
    expect(render(true)).toContain('Rast');
  });

  it('KA12: a note with a koma flat is not changed by a staff without a signature', () => {
    const score = createEmptyScore({ numMeasures: 1 } as never);
    const ev = createNote({ pitches: [createPitch('B', 4, -KOMA_SEMITONES)], baseType: 'quarter' });
    score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = [ev];
    const out = layoutScore(score, { width: 200 }).systems[0].items.filter((it) => it.glyph === 'accidentalKomaFlat' && it.eventId);
    expect(out.length).toBe(1);
    expect((score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events[0] as NoteEvent).pitches[0].alter).toBeCloseTo(-KOMA_SEMITONES, 6);
  });
});
