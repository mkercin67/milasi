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
import { readXmlAlter } from '../../src/io/musicxml/keyAltersXml';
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

describe('M15-5b fractional alter values in MusicXML notes', () => {
  const wrapNote = (alter: string): string =>
    `<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>T</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>2</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><note><pitch><step>B</step><alter>${alter}</alter><octave>4</octave></pitch><duration>8</duration><type>whole</type></note></measure></part></score-partwise>`;
  const firstAlter = (alter: string): number | undefined => {
    const ev = importMusicXml(wrapNote(alter)).score.parts[0].staves[0].measures;
    const e = Object.values(ev)[0].voices[0].events[0] as NoteEvent;
    return e.kind === 'note' ? e.pitches[0].alter : undefined;
  };

  it('KA13: 53-TET values (-0.226, 0.906) and quarter tones (±0.5) become the nearest koma sign, whole values stay', () => {
    expect(sameAlter(readXmlAlter(-0.226).alter ?? 9, komaToAlter(-1))).toBe(true);
    expect(sameAlter(readXmlAlter(0.906).alter ?? 9, komaToAlter(4))).toBe(true);
    expect(sameAlter(readXmlAlter(0.5).alter ?? 9, komaToAlter(1))).toBe(true);
    expect(readXmlAlter(1).alter).toBe(1);
    expect(readXmlAlter(0.3).alter).toBeUndefined();
    expect(readXmlAlter(Number.NaN).alter).toBeUndefined();
  });

  it('KA14: a note with a 53-TET alter stays a note with the koma sign and the report says so; a value with no sign keeps the note at the nearest whole semitone', () => {
    const r = importMusicXml(wrapNote('-0.226'));
    expect(sameAlter(firstAlter('-0.226') ?? 9, komaToAlter(-1))).toBe(true);
    expect(r.issues.map((i) => i.code)).toContain('koma-interpretation');
    // a value with no sign is no longer a rest: the note stays, at the nearest whole semitone, and the report says so
    const odd = importMusicXml(wrapNote('0.3'));
    expect(odd.issues.map((i) => i.code)).toContain('alter-rounded');
    expect(odd.issues.map((i) => i.code)).not.toContain('pitch-invalid');
    expect(firstAlter('0.3')).toBe(0);
    expect(firstAlter('0.039')).toBe(0);
    expect(firstAlter('-0.432')).toBe(0);
    expect(readXmlAlter(0.3, true).alter).toBe(0);
  });

  it('KA15: a quarter-tone sign with no usable meaning (three quarters) is reported, not lost silently', () => {
    const xml = wrapNote('0').replace('<type>whole</type>', '<type>whole</type><accidental>three-quarters-flat</accidental>');
    expect(importMusicXml(xml).issues.map((i) => i.code)).toContain('quarter-sign-ignored');
    expect(importMusicXml(wrapNote('0')).issues.map((i) => i.code)).not.toContain('quarter-sign-ignored');
    const withAlter = wrapNote('-0.5').replace('<type>whole</type>', '<type>whole</type><accidental>quarter-flat</accidental>');
    expect(importMusicXml(withAlter).issues.map((i) => i.code)).not.toContain('quarter-sign-ignored');
  });

  // a MuseScore Rast file: the key has B quarter flat and F sharp, and notes under it carry no alter
  const museScore = (keyXml: string, notes: string): string =>
    `<?xml version="1.0"?><score-partwise version="3.1"><part-list><score-part id="P1"><part-name>T</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions>${keyXml}<time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>${notes}</measure></part></score-partwise>`;
  const KEY = '<key><key-step>B</key-step><key-alter>-0.5</key-alter><key-accidental>quarter-flat</key-accidental><key-step>F</key-step><key-alter>1</key-alter><key-accidental>sharp</key-accidental></key>';
  const n = (step: string, extra = '', oct = 4): string => `<note><pitch><step>${step}</step>${extra.includes('<alter>') ? extra.match(/<alter>[^<]*<\/alter>/)![0] : ''}<octave>${oct}</octave></pitch><duration>1</duration><type>quarter</type>${extra.replace(/<alter>[^<]*<\/alter>/, '')}</note>`;
  const altersOf = (xml: string): number[] => {
    const m = Object.values(importMusicXml(xml).score.parts[0].staves[0].measures)[0];
    return m.voices[0].events.flatMap((e) => (e.kind === 'note' ? [e.pitches[0].alter] : []));
  };

  it('KA16: under a koma key a note with no alter and no sign takes the key; a natural sign and the bar memory keep it natural; slash signs are komas', () => {
    const notes = [
      n('B'), // no alter, no sign: the key's koma flat
      n('F', '<alter>1</alter>'), // explicit
      n('B', '<accidental>natural</accidental>'), // natural
      n('B'), // later in the bar: still natural
      n('B', '<accidental>slash-flat</accidental>'), // koma flat sign with no alter
      n('A', '<accidental>slash-quarter-sharp</accidental>'), // koma sharp
      n('B', '', 5), // other octave: the key again
    ].join('');
    const a = altersOf(museScore(KEY, notes));
    expect(sameAlter(a[0], komaToAlter(-1))).toBe(true);
    expect(a[1]).toBe(1);
    expect(a[2]).toBe(0);
    expect(a[3]).toBe(0);
    expect(sameAlter(a[4], komaToAlter(-1))).toBe(true);
    expect(sameAlter(a[5], komaToAlter(1))).toBe(true);
    expect(sameAlter(a[6], komaToAlter(-1))).toBe(true);
    const r = importMusicXml(museScore(KEY, notes));
    expect(r.issues.map((i) => i.code)).toContain('koma-interpretation');
    expect(r.issues.map((i) => i.code)).not.toContain('quarter-sign-ignored');
  });

  it('KA17: with a standard key nothing changes: a note with no alter is natural, even after a sharp in the same bar', () => {
    const notes = n('F', '<alter>1</alter>') + n('F');
    expect(altersOf(museScore('<key><fifths>0</fifths></key>', notes))).toEqual([1, 0]);
  });
});
