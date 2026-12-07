// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * MusicXML import (M9-5), partwise. Pure: text in, a Score and a report out.
 *
 * Nothing is invented and nothing is dropped silently: whatever MiLaSi cannot hold (chord symbols, text expressions,
 * techniques, ...) is counted in the report, with the first place where it was seen. See docs/design/m9-musicxml.md.
 */
import type {
  BaseDurationType,
  BowingType,
  ChordRoot,
  ChordSymbol,
  Clef,
  ClefChange,
  FiguredBass,
  GraceNote,
  Hairpin,
  Id,
  LyricSyllable,
  MeasureDef,
  NoteEvent,
  Part,
  PageSetup,
  Pedal,
  Pitch,
  PitchStep,
  RestEvent,
  Score,
  ScoreEvent,
  Slur,
  Staff,
  StaffGroup,
  TextMark,
  TextMarkStyle,
  TimeSigDisplay,
  Transposition,
  Voice,
} from '../../core/model';
import { MAX_CHORD_TEXT_LENGTH, MAX_REHEARSAL_LENGTH, MAX_TEXT_MARK_LENGTH, MAX_TEXT_MARKS } from '../../core/model';
import { isValidFinger } from '../../core/chordSymbol';
import { MUSICXML_KIND_TEXT, MUSICXML_TO_KIND } from './chordKinds';
import { readFiguredBass } from './figuredBassXml';
import { normalizeRehearsal, normalizeTextMarks } from '../../core/textMarks';
import { findInstrumentInCatalogue, resolveShortName } from '../../core/instruments';
import { nextFreeChannel } from '../../core/ensemble';
import { concertKeyFifths, isTransposing, transpositionProblems } from '../../core/transposition';
import { newId } from '../../core/factory';
import { autoProgram } from '../../core/partSound';
import { pageSetupProblems } from '../../core/pageSetup';
import { decomposeTicksToRests, durationTicks, measureTicks, PPQ } from '../../core/time';
import { validateScore } from '../../core/validate';
import { readZip, ZipError } from '../zip';
import { isFolkOnlyAlter, readKeyAlters, readXmlAlter, type XmlAlter } from './keyAltersXml';
import { alterToKoma, komaToAlter } from '../../turkish/koma';
import type { KeyAlters } from '../../core/pitch';
import { findChild, findChildren, parseXml, textContent, XmlError, type XmlElement } from '../xml/xml';

export interface ImportIssue {
  /** Stable code; the UI translates it. */
  code: string;
  count: number;
  /** Where it was first seen, "part:measure". */
  where?: string;
  detail?: string;
}

export interface ImportResult {
  score: Score;
  issues: ImportIssue[];
}

/** The file cannot be read as MusicXML at all. */
export class MusicXmlImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MusicXmlImportError';
  }
}

export class Reporter {
  readonly byCode = new Map<string, ImportIssue>();
  add(code: string, where?: string, detail?: string): void {
    const found = this.byCode.get(code);
    if (found) found.count++;
    else this.byCode.set(code, { code, count: 1, where, detail });
  }
  list(): ImportIssue[] {
    return [...this.byCode.values()];
  }
}

const EMPTY: XmlElement = { name: '', attrs: {}, children: [] };
const num = (e: XmlElement | undefined): number | undefined => {
  if (!e) return undefined;
  const v = Number(textContent(e).trim());
  return Number.isFinite(v) ? v : undefined;
};
const str = (e: XmlElement | undefined): string => (e ? textContent(e).trim() : '');
const elements = (e: XmlElement): XmlElement[] => e.children.filter((c): c is XmlElement => typeof c !== 'string');

const BASE_TYPES: Record<string, BaseDurationType> = { whole: 'whole', half: 'half', quarter: 'quarter', eighth: 'eighth', '16th': '16th', '32nd': '32nd' };
const BASE_LIST: BaseDurationType[] = ['whole', 'half', 'quarter', 'eighth', '16th', '32nd'];
const STEPS = new Set(['C', 'D', 'E', 'F', 'G', 'A', 'B']);
const MAX_GRACES = 4;
const MAX_VERSES = 8;

export type Tuplet = { actual: number; normal: number };

export function rhythmFor(ticks: number, typeText: string, dots: number, tuplet: Tuplet | undefined): { baseType: BaseDurationType; dots: number; tuplet?: Tuplet } | undefined {
  const known = BASE_TYPES[typeText];
  if (known && dots <= 2 && durationTicks(known, dots, tuplet) === ticks) return { baseType: known, dots, tuplet };
  const tries: Array<Tuplet | undefined> = tuplet ? [tuplet, undefined] : [undefined];
  for (const t of tries) {
    for (const base of BASE_LIST) {
      for (let d = 0; d <= 2; d++) {
        if (durationTicks(base, d, t) === ticks) return { baseType: base, dots: d, tuplet: t };
      }
    }
  }
  return undefined;
}

interface RawEvent {
  id: Id;
  kind: 'note' | 'rest';
  start: number;
  duration: number;
  staffNo: number;
  voiceNo: string;
  pitches: Pitch[];
  typeText: string;
  dots: number;
  tuplet?: Tuplet;
  wholeMeasure: boolean;
  articulations: string[];
  ornament?: NoteEvent['ornament'];
  fermata?: 'above' | 'below';
  phraseMark?: 'breath' | 'caesura';
  dynamic?: string;
  bowing?: BowingType;
  graces: GraceNote[];
  lyrics: LyricSyllable[];
  slurStarts: Array<{ number: string; placement?: 'above' | 'below' }>;
  slurStops: string[];
  dropped?: boolean;
  /** A note read from an `<unpitched>` element (M15-9): its pitch is the display position. */
  unpitched?: boolean;
}

interface RawDirection {
  tick: number;
  staffNo: number;
  dynamic?: string;
  wedge?: { type: string; number: string };
  /** Text of a `<words>` that is not a tempo (M10): becomes a text mark of the next event of the staff. */
  text?: TextMark;
  /** A `<harmony>` (M12-4): becomes the chord symbol of the next event of the staff. */
  chord?: ChordSymbol;
  /** A `<pedal>` (M14-5): start, stop or change; `line` is true for a pedal drawn with a line. */
  pedal?: { type: 'start' | 'stop' | 'change'; number: string; line: boolean };
  /** A `<figured-bass>` (M14-5): becomes the figures of the next event of the last staff. */
  figured?: FiguredBass;
}

interface RawClef {
  tick: number;
  staffNo: number;
  clef: Clef;
}

interface RawMeasure {
  attrNumber: string;
  implicit: boolean;
  events: RawEvent[];
  directions: RawDirection[];
  clefs: RawClef[];
  contentTicks: number;
  time?: { num: number; den: number; display?: TimeSigDisplay };
  keySig?: number;
  /** A custom key signature (M15-5); present together with keySig = 0. */
  keyAlters?: KeyAlters;
  tempo?: MeasureDef['tempo'];
  rehearsal?: string;
  repeatStart: boolean;
  repeatEnd: boolean;
  endBarline?: 'double' | 'final';
  endings: Array<{ number: number; type: string }>;
  systemBreak: boolean;
  pageBreak: boolean;
}

interface RawPart {
  id: string;
  staffCount: number;
  measures: RawMeasure[];
  /** From <transpose> (written to sounding); the key in this part is then a written key. */
  transposition?: Transposition;
  /** The instrument ids of the unpitched notes of the part (M15-9). */
  unpitchedIds: Set<string>;
}

interface PartInfo {
  id: string;
  name: string;
  abbreviation: string;
  instrumentName: string;
  midiChannel?: number;
  /** General MIDI program 0..127 from `<midi-program>` (1..128 in the file). */
  midiProgram?: number;
  /** Stereo position -1..1 from `<pan>` (degrees -90..90 in the file; other values are clamped). */
  pan?: number;
  /** General MIDI percussion keys 0..127 by instrument id, from `<midi-unpitched>` (1..128 in the file) (M15-9). */
  unpitchedKeys: Map<string, number>;
}

const DYNAMIC_MAP: Record<string, string> = { pp: 'pp', p: 'p', mp: 'mp', mf: 'mf', f: 'f', ff: 'ff', sfz: 'sfz', fp: 'fp', ppp: 'pp', fff: 'ff', sf: 'sfz', sfp: 'fp', fz: 'sfz', rfz: 'sfz' };
const ORNAMENTS: Record<string, NoteEvent['ornament']> = { 'trill-mark': 'trill', mordent: 'mordent', 'inverted-mordent': 'invertedMordent', turn: 'turn' };
const ARTICULATIONS: Record<string, string> = { accent: 'accent', 'strong-accent': 'marcato', staccato: 'staccato', tenuto: 'tenuto', staccatissimo: 'staccato' };
/** `<accidental>` values that stand for a quarter-tone family sign; MiLaSi has no sign for them (Arabic quarter tones). */
const QUARTER_TONE_ACCIDENTALS = new Set(['quarter-flat', 'quarter-sharp', 'three-quarters-flat', 'three-quarters-sharp', 'slash-flat', 'slash-quarter-sharp', 'slash-sharp', 'double-slash-flat', 'sori', 'koron']);

/**
 * The koma value of each `<accidental>` name in the SymbTr collection (M30; checked against the Koma53 column of the
 * collection's own text files for every note with a sign): flat and sharp keep their alter (5 and 4 komas in the AEU
 * tuning), the others are koma signs that carry no alter or a wrong one.
 */
const SYMBTR_SIGN_KOMAS: Record<string, number> = { 'quarter-flat': -1, 'slash-flat': -4, 'quarter-sharp': 1, 'slash-quarter-sharp': 5, 'slash-sharp': 8 };

/** True for a file made by the SymbTr converter, which leaves a `symbtr_txt_note_index` comment in every note. */
const isSymbTr = (text: string): boolean => text.includes('symbtr_txt_note_index');

/** Quarter-tone signs written without an alter (MuseScore) and the half step they stand for; MiLaSi reads ±0.5 as one koma. */
const QUARTER_SIGN_ALTER: Record<string, number> = { 'quarter-flat': -0.5, 'slash-flat': -0.5, koron: -0.5, 'quarter-sharp': 0.5, 'slash-quarter-sharp': 0.5, sori: 0.5 };

const LAYOUT_ONLY = new Set(['stem', 'beam', 'notehead', 'notehead-text', 'footnote', 'level', 'instrument', 'play', 'accidental', 'tie', 'type', 'dot', 'duration', 'voice', 'staff', 'pitch', 'rest', 'chord', 'grace', 'time-modification', 'lyric', 'notations', 'cue', 'unpitched']);

function tempoFrom(metronome: XmlElement | undefined, sound: XmlElement | undefined, words: string): MeasureDef['tempo'] | undefined {
  const soundTempo = sound?.attrs.tempo !== undefined ? Number(sound.attrs.tempo) : undefined;
  if (metronome) {
    const unit = str(findChild(metronome, 'beat-unit'));
    const dots = findChildren(metronome, 'beat-unit-dot').length;
    const bpm = parseFloat(str(findChild(metronome, 'per-minute')));
    const base: Record<string, number> = { '16th': 0.25, eighth: 0.5, quarter: 1, half: 2, whole: 4 };
    if (Number.isFinite(bpm) && bpm > 0 && base[unit] !== undefined) {
      const beatUnit = base[unit] * (dots === 1 ? 1.5 : dots === 2 ? 1.75 : 1);
      return { bpm, beatUnit, ...(words ? { tempoText: words } : {}) };
    }
  }
  if (soundTempo !== undefined && Number.isFinite(soundTempo) && soundTempo > 0) {
    return { bpm: soundTempo, beatUnit: 1, ...(words ? { tempoText: words, hideMetronome: true } : {}) };
  }
  return undefined;
}

function collectNotations(note: XmlElement, ev: RawEvent, rep: Reporter, where: string, pitch?: Pitch): void {
  for (const notations of findChildren(note, 'notations')) {
    for (const n of elements(notations)) {
      if (n.name === 'slur') {
        const number = n.attrs.number ?? '1';
        if (n.attrs.type === 'start') ev.slurStarts.push({ number, placement: n.attrs.placement === 'above' ? 'above' : n.attrs.placement === 'below' ? 'below' : undefined });
        else if (n.attrs.type === 'stop') ev.slurStops.push(number);
      } else if (n.name === 'fermata') {
        ev.fermata = n.attrs.type === 'inverted' ? 'below' : 'above';
      } else if (n.name === 'ornaments') {
        for (const o of elements(n)) {
          const mapped = ORNAMENTS[o.name];
          if (mapped) ev.ornament = mapped;
          else if (o.name !== 'accidental-mark') rep.add('ornament-unsupported', where, o.name);
        }
      } else if (n.name === 'articulations') {
        for (const a of elements(n)) {
          if (a.name === 'breath-mark') ev.phraseMark = 'breath';
          else if (a.name === 'caesura') ev.phraseMark = 'caesura';
          else if (ARTICULATIONS[a.name]) {
            if (a.name === 'staccatissimo') rep.add('articulation-mapped', where, a.name);
            if (!ev.articulations.includes(ARTICULATIONS[a.name])) ev.articulations.push(ARTICULATIONS[a.name]);
          } else rep.add('articulation-unsupported', where, a.name);
        }
      } else if (n.name === 'dynamics') {
        for (const d of elements(n)) if (DYNAMIC_MAP[d.name]) ev.dynamic = DYNAMIC_MAP[d.name];
      } else if (n.name === 'technical') {
        for (const tech of elements(n)) {
          if (tech.name === 'down-bow') ev.bowing = 'down';
          else if (tech.name === 'up-bow') ev.bowing = 'up';
          else if (tech.name === 'fingering') {
            const finger = Number(str(tech).trim());
            if (pitch && /^[0-5]$/.test(str(tech).trim()) && isValidFinger(finger)) pitch.fingering = finger;
            else rep.add('fingering-unsupported', where, str(tech));
          } else rep.add('technical-unsupported', where, tech.name);
        }
      } else if (n.name !== 'tied' && n.name !== 'tuplet') {
        rep.add('notation-unsupported', where, n.name);
      }
    }
  }
}

function collectLyrics(note: XmlElement, ev: RawEvent, rep: Reporter, where: string): void {
  let seq = 0;
  for (const lyric of findChildren(note, 'lyric')) {
    seq++;
    const texts = findChildren(lyric, 'text');
    if (texts.length === 0) continue;
    if (texts.length > 1) rep.add('lyric-elision', where);
    let text = texts.map((t) => textContent(t).trim()).join('');
    if (text === '') continue;
    const syllabic = str(findChild(lyric, 'syllabic'));
    if (syllabic === 'begin' || syllabic === 'middle') text += '-';
    else if (findChild(lyric, 'extend')) text += '_';
    const parsed = parseInt(String(lyric.attrs.number ?? ''), 10);
    const verse = Number.isFinite(parsed) ? parsed : seq;
    if (verse < 1 || verse > MAX_VERSES) {
      rep.add('lyric-verse-limit', where, String(verse));
      continue;
    }
    if (!ev.lyrics.some((l) => l.verse === verse)) ev.lyrics.push({ verse, text });
  }
}

function readClef(c: XmlElement, rep: Reporter, where: string): Clef {
  const sign = str(findChild(c, 'sign'));
  const line = num(findChild(c, 'line')) ?? (sign === 'F' ? 4 : sign === 'C' ? 3 : 2);
  const shift = num(findChild(c, 'clef-octave-change'));
  if (sign === 'percussion') return { sign: 'P', line: 2 };
  if (sign !== 'G' && sign !== 'F' && sign !== 'C') rep.add('clef-unsupported', where, sign);
  const clef = { sign: sign === 'F' ? 'F' : sign === 'C' ? 'C' : 'G', line: Math.min(5, Math.max(1, Math.round(line))) } as Clef;
  if (shift === -1 || shift === 1) {
    if (clef.sign !== 'C') (clef as { octaveShift?: number }).octaveShift = shift;
  } else if (shift !== undefined && shift !== 0) rep.add('clef-octave-unsupported', where, String(shift));
  return clef;
}

/** Style of a `<words>` text: an explicit upright font is plain, bold italic is technique, anything else an expression. */
function wordsStyle(w: XmlElement): TextMarkStyle {
  if (w.attrs['font-style'] === 'normal') return 'plain';
  return w.attrs['font-style'] === 'italic' && w.attrs['font-weight'] === 'bold' ? 'technique' : 'expression';
}

/** A `<root>` or `<bass>` as a chord root; undefined when the step or the alteration is not one MiLaSi writes. */
function chordRootOf(e: XmlElement | undefined, tag: 'root' | 'bass'): ChordRoot | undefined {
  if (!e) return undefined;
  const step = str(findChild(e, `${tag}-step`));
  const alter = num(findChild(e, `${tag}-alter`)) ?? 0;
  if (!STEPS.has(step) || !Number.isInteger(alter) || alter < -2 || alter > 2) return undefined;
  return { step: step as PitchStep, alter };
}

const rootName = (r: ChordRoot): string => r.step + (r.alter > 0 ? '#'.repeat(r.alter) : r.alter < 0 ? 'b'.repeat(-r.alter) : '');

/** A `<harmony>` as a chord symbol (M12-4): structured for the kinds MiLaSi knows, text for the rest (and reported). */
function readHarmony(h: XmlElement, rm: RawMeasure, tick: number, rep: Reporter, where: string): void {
  const kindEl = findChild(h, 'kind');
  const kindName = str(kindEl).trim();
  const kindText = kindEl?.attrs.text ?? '';
  const rootEl = findChild(h, 'root');
  const root = chordRootOf(rootEl, 'root');
  const bass = chordRootOf(findChild(h, 'bass'), 'bass');
  const hideRoot = findChild(rootEl ?? h, 'root-step')?.attrs.text === '';
  let symbol: ChordSymbol | undefined;
  const known = MUSICXML_TO_KIND.get(kindName);
  if (root && known && !hideRoot) {
    symbol = { root, kind: known, ...(bass ? { bass } : {}) };
    if (findChild(h, 'degree')) rep.add('chord-symbol-simplified', where, `${rootName(root)} ${kindName}`);
  } else {
    // text form: the display text the file gives, else the root and the usual short text of the kind
    let name: string;
    // a none kind is "no chord": programs still write a root for it, which is not part of the text
    if (kindName === 'none') name = kindText !== '' ? kindText : 'N.C.';
    else if (kindEl && kindName === 'other' && kindText !== '') name = (hideRoot || !root ? '' : rootName(root)) + kindText;
    else {
      name = (root && !hideRoot ? rootName(root) : '') + (kindText !== '' ? kindText : (MUSICXML_KIND_TEXT[kindName] ?? kindName));
      if (kindName !== '' && kindName !== 'other') rep.add('chord-symbol-simplified', where, name);
    }
    if (bass && !hideRoot) name += `/${rootName(bass)}`;
    name = Array.from(name.trim()).slice(0, MAX_CHORD_TEXT_LENGTH).join('');
    if (name !== '') symbol = { text: name };
  }
  if (!symbol) {
    rep.add('chord-symbol-simplified', where, kindName);
    return;
  }
  const staffNo = num(findChild(h, 'staff')) ?? 1;
  rm.directions.push({ tick, staffNo, chord: symbol });
}

function readDirection(child: XmlElement, rm: RawMeasure, cursor: number, wantInfo: boolean, rep: Reporter, where: string): void {
  const staffNo = num(findChild(child, 'staff')) ?? 1;
  const sound = findChild(child, 'sound');
  let metronome: XmlElement | undefined;
  let words = '';
  const wordEls: XmlElement[] = [];
  for (const dt of findChildren(child, 'direction-type')) {
    for (const d of elements(dt)) {
      if (d.name === 'dynamics') {
        for (const dyn of elements(d)) {
          const mapped = DYNAMIC_MAP[dyn.name];
          if (!mapped) rep.add('dynamic-unsupported', where, dyn.name);
          else {
            if (mapped !== dyn.name) rep.add('dynamic-mapped', where, `${dyn.name} -> ${mapped}`);
            rm.directions.push({ tick: cursor, staffNo, dynamic: mapped });
          }
        }
      } else if (d.name === 'wedge') {
        const type = d.attrs.type ?? '';
        if (type === 'crescendo' || type === 'diminuendo' || type === 'stop') rm.directions.push({ tick: cursor, staffNo, wedge: { type, number: d.attrs.number ?? '1' } });
        else rep.add('wedge-unsupported', where, type);
      } else if (d.name === 'pedal') {
        const type = d.attrs.type ?? '';
        if (type === 'start' || type === 'stop' || type === 'change') rm.directions.push({ tick: cursor, staffNo, pedal: { type, number: d.attrs.number ?? '1', line: d.attrs.line === 'yes' } });
        else if (type !== 'continue') rep.add('direction-unsupported', where, `pedal ${type}`);
      } else if (d.name === 'metronome') metronome = d;
      else if (d.name === 'words') {
        words = str(d);
        wordEls.push(d);
      } else if (d.name === 'rehearsal') {
        const text = str(d);
        const kept = normalizeRehearsal(text);
        if (kept && Array.from(text.trim()).length > MAX_REHEARSAL_LENGTH) rep.add('text-shortened', where, kept);
        if (kept && !rm.rehearsal) rm.rehearsal = kept;
      } else rep.add('direction-unsupported', where, d.name);
    }
  }
  const tempo = wantInfo ? tempoFrom(metronome, sound, words) : undefined;
  if (tempo) {
    if (!rm.tempo) rm.tempo = tempo;
  } else {
    const placement = child.attrs.placement === 'below' ? 'below' : 'above';
    for (const w of wordEls) {
      const text = str(w);
      const marks = normalizeTextMarks([{ text, style: wordsStyle(w), placement }]);
      if (!marks) continue;
      if (Array.from(text.trim()).length > MAX_TEXT_MARK_LENGTH) rep.add('text-shortened', where, marks[0].text);
      rm.directions.push({ tick: cursor, staffNo, text: marks[0] });
    }
  }
}

function readPart(part: XmlElement, partNo: number, rep: Reporter, wantInfo: boolean, folk = false, symbtr = false): RawPart {
  const raw: RawPart = { id: part.attrs.id ?? '', staffCount: 1, measures: [], unpitchedIds: new Set() };
  let divisions = 1;
  let transposeReported = false;
  const pendingGraces = new Map<string, GraceNote[]>();
  /** The koma key signature in force (undefined with a standard key). */
  let curKeyAlters: KeyAlters | undefined;

  findChildren(part, 'measure').forEach((m, mi) => {
    /** What each pitch (letter and octave) was altered to earlier in this bar, for a koma key. */
    const measureAlters = new Map<string, number>();
    const where = `${partNo}:${m.attrs.number ?? mi + 1}`;
    const rm: RawMeasure = {
      attrNumber: m.attrs.number ?? String(mi + 1),
      implicit: m.attrs.implicit === 'yes',
      events: [],
      directions: [],
      clefs: [],
      contentTicks: 0,
      repeatStart: false,
      repeatEnd: false,
      endings: [],
      systemBreak: false,
      pageBreak: false,
    };
    raw.measures.push(rm);
    let cursor = 0;
    let maxEnd = 0;
    let last: RawEvent | undefined;
    const toTicks = (d: number): number => {
      const t = (d * PPQ) / divisions;
      if (!Number.isInteger(t)) rep.add('duration-rounded', where);
      return Math.round(t);
    };

    for (const child of elements(m)) {
      if (child.name === 'attributes') {
        const div = num(findChild(child, 'divisions'));
        if (div && div > 0) divisions = div;
        const transpose = findChild(child, 'transpose');
        if (transpose && !raw.transposition && !transposeReported) {
          const chromatic = num(findChild(transpose, 'chromatic')) ?? 0;
          const diatonicRaw = num(findChild(transpose, 'diatonic'));
          const octave = num(findChild(transpose, 'octave-change')) ?? 0;
          const t: Transposition = {
            diatonic: diatonicRaw ?? Math.round((chromatic * 7) / 12),
            chromatic,
            ...(octave !== 0 ? { octaveChange: octave } : {}),
          };
          if (transpositionProblems(t).length > 0) {
            transposeReported = true;
            rep.add('transposing-part', where);
          } else if (isTransposing(t)) raw.transposition = t;
        }
        const staves = num(findChild(child, 'staves'));
        if (staves && staves > raw.staffCount) raw.staffCount = Math.min(Math.floor(staves), 8);
        const key = findChild(child, 'key');
        if (key) {
          const fifths = num(findChild(key, 'fifths'));
          const custom = readKeyAlters(key, folk);
          if (fifths !== undefined && Number.isInteger(fifths) && fifths >= -7 && fifths <= 7) {
            rm.keySig = fifths;
            curKeyAlters = undefined;
          } else if (custom.keyAlters) {
            rm.keySig = 0;
            rm.keyAlters = custom.keyAlters;
            curKeyAlters = custom.keyAlters;
            if (custom.komaRead) rep.add('koma-interpretation', where);
            if (custom.unsupported && wantInfo) rep.add('key-unsupported', where);
          } else if (wantInfo) rep.add('key-unsupported', where);
        }
        const time = findChild(child, 'time');
        if (time && wantInfo) {
          const beatsText = str(findChild(time, 'beats'));
          const beatType = num(findChild(time, 'beat-type'));
          const beats = beatsText.split('+').reduce((t, x) => t + (Number(x) || 0), 0);
          if (beats > 0 && beatType && Number.isInteger(beats) && Number.isInteger(beatType)) {
            if (beatsText.includes('+')) rep.add('time-compound', where, beatsText);
            const symbol = time.attrs.symbol;
            const display: TimeSigDisplay | undefined = symbol === 'common' && beats === 4 && beatType === 4 ? 'common' : symbol === 'cut' && beats === 2 && beatType === 2 ? 'cut' : undefined;
            rm.time = { num: beats, den: beatType, display };
          } else rep.add('time-unsupported', where, beatsText);
        }
        // `<staff-lines>1</staff-lines>` with the percussion clef is a one-line staff (M24)
        const oneLine = (n: number): boolean =>
          findChildren(child, 'staff-details').some((d) => (Number(d.attrs.number ?? 1) || 1) === n && num(findChild(d, 'staff-lines')) === 1);
        for (const c of findChildren(child, 'clef')) {
          const staffNo = Number(c.attrs.number ?? 1) || 1;
          const read = readClef(c, rep, where);
          rm.clefs.push({ tick: cursor, staffNo, clef: read.sign === 'P' && oneLine(staffNo) ? { sign: 'P', line: 1 } : read });
        }
      } else if (child.name === 'print') {
        if (child.attrs['new-page'] === 'yes') rm.pageBreak = true;
        else if (child.attrs['new-system'] === 'yes') rm.systemBreak = true;
      } else if (child.name === 'barline') {
        const loc = child.attrs.location ?? 'right';
        const style = str(findChild(child, 'bar-style'));
        const repeat = findChild(child, 'repeat');
        if (repeat?.attrs.direction === 'forward' && loc === 'left') rm.repeatStart = true;
        if (repeat?.attrs.direction === 'backward' && loc === 'right') rm.repeatEnd = true;
        if (loc === 'right' && !repeat) {
          if (style === 'light-light') rm.endBarline = 'double';
          else if (style === 'light-heavy') rm.endBarline = 'final';
        }
        for (const ending of findChildren(child, 'ending')) {
          const n = parseInt(String(ending.attrs.number ?? '').split(/[ ,]+/)[0], 10);
          if (Number.isFinite(n)) rm.endings.push({ number: n, type: ending.attrs.type ?? '' });
        }
      } else if (child.name === 'backup') {
        cursor = Math.max(0, cursor - toTicks(num(findChild(child, 'duration')) ?? 0));
      } else if (child.name === 'forward') {
        cursor += toTicks(num(findChild(child, 'duration')) ?? 0);
        maxEnd = Math.max(maxEnd, cursor);
      } else if (child.name === 'harmony') readHarmony(child, rm, cursor + toTicks(num(findChild(child, 'offset')) ?? 0), rep, where);
      else if (child.name === 'figured-bass') {
        const read = readFiguredBass(child);
        if (read.simplified) rep.add('figured-bass-simplified', where);
        if (read.figuredBass) rm.directions.push({ tick: cursor, staffNo: 1, figured: read.figuredBass });
      }
      else if (child.name === 'direction') readDirection(child, rm, cursor, wantInfo, rep, where);
      else if (child.name === 'note') {
        const isGrace = Boolean(findChild(child, 'grace'));
        const isChord = Boolean(findChild(child, 'chord'));
        const staffNo = num(findChild(child, 'staff')) ?? 1;
        const voiceNo = str(findChild(child, 'voice')) || '1';
        if (staffNo > raw.staffCount) raw.staffCount = Math.min(Math.floor(staffNo), 8);
        if (findChild(child, 'cue')) {
          rep.add('cue-notes', where);
          continue;
        }
        for (const c of elements(child)) if (!LAYOUT_ONLY.has(c.name)) rep.add('note-element-ignored', where, c.name);
        const pitchEl = findChild(child, 'pitch');
        let pitch: Pitch | undefined;
        if (pitchEl) {
          const step = str(findChild(pitchEl, 'step'));
          const octave = num(findChild(pitchEl, 'octave'));
          const alterEl = findChild(pitchEl, 'alter');
          const sign = str(findChild(child, 'accidental'));
          const memKey = `${step}${octave}`;
          let alterRead: XmlAlter;
          if (symbtr && SYMBTR_SIGN_KOMAS[sign] !== undefined) alterRead = { alter: komaToAlter(SYMBTR_SIGN_KOMAS[sign]), interpreted: false };
          else if (alterEl) alterRead = readXmlAlter(num(alterEl) ?? 0, true, folk);
          else if (QUARTER_SIGN_ALTER[sign] !== undefined) alterRead = readXmlAlter(QUARTER_SIGN_ALTER[sign], true, folk);
          else if (sign === '' && curKeyAlters) {
            // a koma key signature (MuseScore): a note with no alter and no sign keeps what the bar or the key says
            alterRead = { alter: measureAlters.get(memKey) ?? curKeyAlters[step as PitchStep] ?? 0, interpreted: false };
          } else alterRead = { alter: 0, interpreted: false };
          if (STEPS.has(step) && octave !== undefined && Number.isInteger(octave) && alterRead.alter !== undefined) {
            pitch = { step: step as PitchStep, octave, alter: alterRead.alter };
            if (curKeyAlters) measureAlters.set(memKey, alterRead.alter);
            if (alterRead.interpreted) rep.add('koma-interpretation', where);
            if (alterRead.rounded) rep.add('alter-rounded', where);
          } else rep.add('pitch-invalid', where);
          // a quarter-tone sign with no usable meaning (three quarters, ...) would be lost without a word
          if (Number.isInteger(num(alterEl) ?? 0) && QUARTER_TONE_ACCIDENTALS.has(sign) && QUARTER_SIGN_ALTER[sign] === undefined) rep.add('quarter-sign-ignored', where, sign);
        }
        // an unpitched note (a percussion staff, M15-9) is read at its display position; the part decides later what it is
        const unpitchedEl = findChild(child, 'unpitched');
        if (!pitchEl && unpitchedEl) {
          const dStep = str(findChild(unpitchedEl, 'display-step')) || 'E';
          const dOctave = num(findChild(unpitchedEl, 'display-octave')) ?? 4;
          if (STEPS.has(dStep) && Number.isInteger(dOctave)) {
            pitch = { step: dStep as PitchStep, octave: dOctave, alter: 0 };
            raw.unpitchedIds.add(findChild(child, 'instrument')?.attrs.id ?? '');
          } else rep.add('pitch-invalid', where);
        }
        const tieStart = findChildren(child, 'tie').some((t) => t.attrs.type === 'start') || findChildren(findChild(child, 'notations') ?? EMPTY, 'tied').some((t) => t.attrs.type === 'start');
        if (pitch && tieStart) pitch.tiedToNext = true;

        if (isGrace) {
          if (pitch) {
            const typeText = str(findChild(child, 'type'));
            const base = typeText === '16th' ? '16th' : typeText === '32nd' ? '32nd' : 'eighth';
            if (typeText !== 'eighth' && typeText !== '16th' && typeText !== '32nd') rep.add('grace-mapped', where, typeText);
            const key = `${staffNo}:${voiceNo}`;
            const list = pendingGraces.get(key) ?? [];
            list.push({ kind: findChild(child, 'grace')?.attrs.slash === 'yes' ? 'acciaccatura' : 'appoggiatura', pitch: { step: pitch.step, octave: pitch.octave, alter: pitch.alter }, baseType: base } as GraceNote);
            pendingGraces.set(key, list);
          }
          continue;
        }
        if (isChord) {
          if (last && last.kind === 'note' && pitch) {
            last.pitches.push(pitch);
            collectNotations(child, last, rep, where, pitch);
          }
          continue;
        }
        const isRest = Boolean(findChild(child, 'rest'));
        const duration = toTicks(num(findChild(child, 'duration')) ?? 0);
        const tm = findChild(child, 'time-modification');
        const tuplet = tm ? { actual: num(findChild(tm, 'actual-notes')) ?? 0, normal: num(findChild(tm, 'normal-notes')) ?? 0 } : undefined;
        const ev: RawEvent = {
          id: newId(),
          kind: isRest || !pitch ? 'rest' : 'note',
          start: cursor,
          duration,
          staffNo,
          voiceNo,
          pitches: pitch && !isRest ? [pitch] : [],
          typeText: str(findChild(child, 'type')),
          dots: findChildren(child, 'dot').length,
          tuplet: tuplet && tuplet.actual > 0 && tuplet.normal > 0 ? tuplet : undefined,
          wholeMeasure: findChild(child, 'rest')?.attrs.measure === 'yes',
          articulations: [],
          graces: [],
          lyrics: [],
          slurStarts: [],
          slurStops: [],
          ...(unpitchedEl ? { unpitched: true } : {}),
        };
        const gl = pendingGraces.get(`${staffNo}:${voiceNo}`);
        if (gl && gl.length > 0) {
          if (ev.kind === 'note') {
            ev.graces = gl.slice(0, MAX_GRACES);
            if (gl.length > MAX_GRACES) rep.add('grace-limit', where);
          } else rep.add('grace-dropped', where);
          pendingGraces.delete(`${staffNo}:${voiceNo}`);
        }
        collectNotations(child, ev, rep, where, pitch);
        collectLyrics(child, ev, rep, where);
        rm.events.push(ev);
        last = ev;
        cursor += duration;
        maxEnd = Math.max(maxEnd, cursor);
      }
    }
    rm.contentTicks = maxEnd;
  });
  if (pendingGraces.size > 0) rep.add('grace-dropped', `${partNo}`);
  return raw;
}

export function restEvent(ticks: number, wholeMeasure: boolean): RestEvent[] {
  if (wholeMeasure) return [{ kind: 'rest', id: newId(), baseType: 'whole', dots: 0, duration: ticks, wholeMeasure: true } as RestEvent];
  return decomposeTicksToRests(ticks).map((d) => ({ kind: 'rest' as const, id: newId(), baseType: d.baseType, dots: d.dots, duration: d.duration }) as RestEvent);
}

const pitchOf = (p: Pitch): Pitch => ({ step: p.step, octave: p.octave, alter: p.alter, ...(p.tiedToNext ? { tiedToNext: true } : {}), ...(p.fingering !== undefined ? { fingering: p.fingering } : {}) });

function buildVoice(events: RawEvent[], length: number, rep: Reporter, where: string): ScoreEvent[] {
  const out: ScoreEvent[] = [];
  let pos = 0;
  const sorted = [...events].sort((a, b) => a.start - b.start);
  for (const raw of sorted) {
    if (raw.start < pos || raw.start + raw.duration > length + 0) {
      if (raw.start < pos) {
        raw.dropped = true;
        rep.add('overlapping-notes', where);
        continue;
      }
    }
    if (raw.duration <= 0) {
      raw.dropped = true;
      rep.add('zero-duration', where);
      continue;
    }
    if (raw.start > pos) out.push(...restEvent(raw.start - pos, false));
    const r = rhythmFor(raw.duration, raw.typeText, raw.dots, raw.tuplet);
    if (raw.kind === 'rest') {
      // the first rest keeps the id of the file's rest, so that marks and chord symbols given to it find it
      if (raw.wholeMeasure && raw.start === 0 && raw.duration === length) out.push(...restEvent(length, true).map((e, i) => (i === 0 ? { ...e, id: raw.id } : e)));
      else if (r) out.push({ kind: 'rest', id: raw.id, baseType: r.baseType, dots: r.dots, duration: raw.duration, ...(r.tuplet ? { tuplet: r.tuplet } : {}), ...(raw.fermata ? { fermata: raw.fermata } : {}) } as RestEvent);
      else out.push(...restEvent(raw.duration, false).map((e, i) => (i === 0 ? { ...e, id: raw.id } : e)));
    } else {
      const extras = {
        articulations: raw.articulations,
        ...(raw.dynamic ? { dynamic: raw.dynamic } : {}),
        ...(raw.bowing ? { bowing: raw.bowing } : {}),
        ...(raw.ornament ? { ornament: raw.ornament } : {}),
        ...(raw.fermata ? { fermata: raw.fermata } : {}),
        ...(raw.phraseMark ? { phraseMark: raw.phraseMark } : {}),
        ...(raw.graces.length > 0 ? { graces: raw.graces } : {}),
        ...(raw.lyrics.length > 0 ? { lyrics: raw.lyrics } : {}),
      };
      const tiedAtEnd = raw.pitches.some((p) => p.tiedToNext);
      if (r) {
        out.push({ kind: 'note', ...extras, id: raw.id, pitches: raw.pitches.map(pitchOf), baseType: r.baseType, dots: r.dots, duration: raw.duration, ...(r.tuplet ? { tuplet: r.tuplet } : {}), ...(tiedAtEnd ? { tiedToNext: true } : {}) } as NoteEvent);
      } else {
        rep.add('duration-tied', where);
        const pieces = decomposeTicksToRests(raw.duration);
        pieces.forEach((piece, i) => {
          const tied = i < pieces.length - 1 || tiedAtEnd;
          out.push({
            kind: 'note',
            ...(i === 0 ? extras : { articulations: [] }),
            id: i === 0 ? raw.id : newId(),
            pitches: raw.pitches.map((p) => ({ step: p.step, octave: p.octave, alter: p.alter, ...(tied ? { tiedToNext: true } : {}), ...(i === 0 && p.fingering !== undefined ? { fingering: p.fingering } : {}) })),
            baseType: piece.baseType,
            dots: piece.dots,
            duration: piece.duration,
            ...(tied ? { tiedToNext: true } : {}),
          } as NoteEvent);
        });
      }
    }
    pos = raw.start + raw.duration;
  }
  if (pos < length) out.push(...restEvent(length - pos, pos === 0));
  return out;
}

const PAPERS: Array<{ paper: string; w: number; h: number }> = [
  { paper: 'A4', w: 210, h: 297 },
  { paper: 'A5', w: 148, h: 210 },
  { paper: 'Letter', w: 215.9, h: 279.4 },
];

function pageSetupFrom(defaults: XmlElement | undefined, rep: Reporter): PageSetup | undefined {
  if (!defaults) return undefined;
  const scaling = findChild(defaults, 'scaling');
  const layout = findChild(defaults, 'page-layout');
  const mm = num(scaling ? findChild(scaling, 'millimeters') : undefined);
  const tenths = num(scaling ? findChild(scaling, 'tenths') : undefined);
  const w = num(layout ? findChild(layout, 'page-width') : undefined);
  const h = num(layout ? findChild(layout, 'page-height') : undefined);
  if (!mm || !tenths || !w || !h) return undefined;
  const k = mm / tenths;
  const widthMm = w * k;
  const heightMm = h * k;
  const margins = layout ? findChild(layout, 'page-margins') : undefined;
  const r1 = (v: number): number => Math.round(v * 10) / 10;
  const m = (name: string): number => r1((num(margins ? findChild(margins, name) : undefined) ?? 0) * k);
  const pw = Math.min(widthMm, heightMm);
  const ph = Math.max(widthMm, heightMm);
  const found = PAPERS.find((p) => Math.abs(p.w - pw) < 1.5 && Math.abs(p.h - ph) < 1.5);
  const setup = {
    paper: found?.paper ?? 'custom',
    orientation: widthMm > heightMm ? 'landscape' : 'portrait',
    ...(found ? {} : { widthMm: r1(pw), heightMm: r1(ph) }),
    marginsMm: { top: m('top-margin'), bottom: m('bottom-margin'), left: m('left-margin'), right: m('right-margin') },
    staffHeightMm: Math.round(40 * k * 100) / 100,
  } as unknown as PageSetup;
  if (pageSetupProblems(setup).length > 0) {
    rep.add('page-setup-ignored');
    return undefined;
  }
  return setup;
}

type Timed = { id: Id; staffNo: number; abs: number; end: number; ev: RawEvent };

function findEvent(staves: Staff[], id: Id): ScoreEvent | undefined {
  for (const st of staves) for (const sm of Object.values(st.measures)) for (const v of sm.voices) {
    const ev = v.events.find((e) => e.id === id);
    if (ev) return ev;
  }
  return undefined;
}

function resolveSpans(rp: RawPart, staves: Staff[], measures: MeasureDef[], lengths: number[], rep: Reporter, partNo: number): void {
  const offsets: number[] = [];
  let acc = 0;
  for (let i = 0; i < measures.length; i++) {
    offsets.push(acc);
    acc += lengths[i];
  }
  const timed: Timed[] = [];
  rp.measures.forEach((rm, mi) => {
    if (mi >= measures.length) return;
    for (const ev of rm.events) {
      if (ev.dropped) continue;
      timed.push({ id: ev.id, staffNo: ev.staffNo, abs: offsets[mi] + ev.start, end: offsets[mi] + ev.start + ev.duration, ev });
    }
  });
  const notes = (s: number): Timed[] => timed.filter((t) => t.staffNo === s && t.ev.kind === 'note' && t.ev.pitches.length > 0).sort((a, b) => a.abs - b.abs);
  const sorted = [...timed].sort((a, b) => a.abs - b.abs);

  const open = new Map<string, { start: Timed; placement?: 'above' | 'below' }>();
  for (const t of sorted) {
    for (const stop of t.ev.slurStops) {
      const o = open.get(stop);
      if (!o) {
        rep.add('slur-unmatched', `${partNo}`);
        continue;
      }
      open.delete(stop);
      const staff = staves[t.staffNo - 1];
      if (o.start.staffNo !== t.staffNo) rep.add('cross-staff-slur', `${partNo}`);
      else if (o.start.id === t.id || !staff) rep.add('slur-one-note', `${partNo}`);
      else (staff.slurs ??= []).push({ id: newId(), startEventId: o.start.id, endEventId: t.id, ...(o.placement ? { placement: o.placement } : {}) } as Slur);
    }
    for (const st of t.ev.slurStarts) open.set(st.number, { start: t, placement: st.placement });
  }
  if (open.size > 0) rep.add('slur-unmatched', `${partNo}`);

  const hairOpen = new Map<string, { type: 'crescendo' | 'diminuendo'; start: Timed }>();
  const pedalOpen = new Map<string, { start: Timed; line: boolean }>();
  rp.measures.forEach((rm, mi) => {
    if (mi >= measures.length) return;
    for (const d of rm.directions) {
      const abs = offsets[mi] + d.tick;
      const staff = staves[d.staffNo - 1] ?? staves[0];
      const sNo = staves[d.staffNo - 1] ? d.staffNo : 1;
      if (d.figured) {
        // figures belong to the bass: the last staff of the part, as the pedal does
        const target = sorted.find((t) => t.staffNo === staves.length && t.abs >= abs);
        const ev = target ? findEvent(staves, target.id) : undefined;
        if (ev && !ev.figuredBass) ev.figuredBass = d.figured;
        else rep.add('figured-bass-unattached', `${partNo}:${mi + 1}`);
      } else if (d.pedal) {
        const key = d.pedal.number;
        const last = staves.length;
        const here = sorted.find((t) => t.staffNo === last && t.abs >= abs);
        const close = (endEvent: Timed | undefined): void => {
          const o = pedalOpen.get(key);
          pedalOpen.delete(key);
          if (!o || !endEvent) rep.add('pedal-unclosed', `${partNo}:${mi + 1}`);
          else (staves[last - 1].pedals ??= []).push({ id: newId(), startEventId: o.start.id, endEventId: endEvent.id, ...(o.line ? { style: 'line' } : {}) } as Pedal);
        };
        if (d.pedal.type === 'stop') {
          const o = pedalOpen.get(key);
          close(o ? sorted.filter((t) => t.staffNo === last && t.end <= abs && t.abs >= o.start.abs).pop() : undefined);
        } else {
          if (d.pedal.type === 'change') close(here);
          else if (pedalOpen.has(key)) close(undefined);
          if (here) pedalOpen.set(key, { start: here, line: d.pedal.line });
          else rep.add('pedal-unclosed', `${partNo}:${mi + 1}`);
        }
      } else if (d.chord) {
        const target = sorted.find((t) => t.staffNo === sNo && t.abs >= abs);
        const ev = target ? findEvent(staves, target.id) : undefined;
        if (ev && !ev.chordSymbol) ev.chordSymbol = d.chord;
        else rep.add('chord-symbol-unattached', `${partNo}:${mi + 1}`, 'text' in d.chord ? d.chord.text : d.chord.root.step);
      } else if (d.text) {
        const target = sorted.find((t) => t.staffNo === sNo && t.abs >= abs);
        const ev = target ? findEvent(staves, target.id) : undefined;
        if (ev && (ev.texts?.length ?? 0) < MAX_TEXT_MARKS) ev.texts = [...(ev.texts ?? []), d.text];
        else rep.add('text-expressions', `${partNo}:${mi + 1}`, d.text.text);
      } else if (d.dynamic) {
        const target = notes(sNo).find((t) => t.abs >= abs);
        const ev = target ? findEvent(staves, target.id) : undefined;
        if (ev && ev.kind === 'note') ev.dynamic = d.dynamic as NoteEvent['dynamic'];
        else rep.add('dynamic-unattached', `${partNo}:${mi + 1}`);
      } else if (d.wedge) {
        const key = `${sNo}:${d.wedge.number}`;
        if (d.wedge.type === 'stop') {
          const o = hairOpen.get(key);
          hairOpen.delete(key);
          const endNote = o ? notes(sNo).filter((t) => t.end <= abs && t.abs >= o.start.abs).pop() : undefined;
          if (!o || !endNote || endNote.id === o.start.id) rep.add('hairpin-unmatched', `${partNo}:${mi + 1}`);
          else (staff.hairpins ??= []).push({ id: newId(), type: o.type, startEventId: o.start.id, endEventId: endNote.id } as Hairpin);
        } else {
          const start = notes(sNo).find((t) => t.abs >= abs);
          if (start) hairOpen.set(key, { type: d.wedge.type as 'crescendo' | 'diminuendo', start });
          else rep.add('hairpin-unmatched', `${partNo}:${mi + 1}`);
        }
      }
    }
  });
  if (hairOpen.size > 0) rep.add('hairpin-unmatched', `${partNo}`);
  if (pedalOpen.size > 0) rep.add('pedal-unclosed', `${partNo}`);
}

/** Imports a MusicXML document (partwise) from its XML text. */
/** True when any `<alter>` or `<key-alter>` anywhere in the document is a 2 or 3 koma value (see isFolkOnlyAlter). */
function hasFolkOnlyAlter(root: XmlElement): boolean {
  const stack: XmlElement[] = [root];
  while (stack.length > 0) {
    const e = stack.pop()!;
    if ((e.name === 'alter' || e.name === 'key-alter') && isFolkOnlyAlter(Number(str(e)))) return true;
    for (const c of e.children) if (typeof c !== 'string') stack.push(c);
  }
  return false;
}

export function importMusicXml(text: string): ImportResult {
  let root: XmlElement;
  try {
    root = parseXml(text);
  } catch (e) {
    if (e instanceof XmlError) throw new MusicXmlImportError(`Not a valid XML file: ${e.message}`);
    throw e;
  }
  if (root.name === 'score-timewise') throw new MusicXmlImportError('Timewise MusicXML (score-timewise) is not supported; save the file as partwise MusicXML');
  if (root.name !== 'score-partwise') throw new MusicXmlImportError(`Not a MusicXML score (the root element is <${root.name}>)`);
  const rep = new Reporter();
  // Program 1 (piano) is what most programs and scripts write when nobody chose a sound, so in a file from elsewhere it is
  // not taken as a choice (it would turn a flute into a piano); in a file of MiLaSi it is exact (M13-3c-5).
  const software = str(findChild(findChild(findChild(root, 'identification') ?? EMPTY, 'encoding') ?? EMPTY, 'software'));
  const ownFile = /^MiLaSi/i.test(software.trim());

  const infos: PartInfo[] = [];
  const groupSpecs = new Map<string, { start: number; end?: number; name?: string; symbol: string; barline: string }>();
  const partList = findChild(root, 'part-list');
  if (!partList) throw new MusicXmlImportError('The file has no part list');
  for (const el of elements(partList)) {
    if (el.name === 'score-part') {
      const unpitchedKeys = new Map<string, number>();
      for (const m of findChildren(el, 'midi-instrument')) {
        const k = num(findChild(m, 'midi-unpitched'));
        if (k !== undefined && Number.isInteger(k) && k >= 1 && k <= 128) unpitchedKeys.set(m.attrs.id ?? '', k - 1);
      }
      const mi = findChild(el, 'midi-instrument');
      const ch = num(mi ? findChild(mi, 'midi-channel') : undefined);
      const pr = num(mi ? findChild(mi, 'midi-program') : undefined);
      const pn = num(mi ? findChild(mi, 'pan') : undefined);
      infos.push({
        id: el.attrs.id ?? '',
        name: str(findChild(el, 'part-name')),
        abbreviation: str(findChild(el, 'part-abbreviation')),
        instrumentName: str(findChild(findChild(el, 'score-instrument') ?? EMPTY, 'instrument-name')),
        midiChannel: ch !== undefined && Number.isInteger(ch) && ch >= 1 && ch <= 16 ? ch - 1 : undefined,
        midiProgram: pr !== undefined && Number.isInteger(pr) && pr >= 1 && pr <= 128 ? pr - 1 : undefined,
        pan: pn !== undefined && Number.isFinite(pn) ? Math.max(-90, Math.min(90, pn)) / 90 : undefined,
        unpitchedKeys,
      });
    } else if (el.name === 'part-group') {
      const number = el.attrs.number ?? '1';
      if (el.attrs.type === 'start') groupSpecs.set(number, { start: infos.length, name: str(findChild(el, 'group-name')) || undefined, symbol: str(findChild(el, 'group-symbol')), barline: str(findChild(el, 'group-barline')) });
      else if (el.attrs.type === 'stop') {
        const g = groupSpecs.get(number);
        if (g) g.end = infos.length - 1;
      }
    }
  }

  const partEls = findChildren(root, 'part');
  if (partEls.length === 0) throw new MusicXmlImportError('The file has no parts');
  // The folk sign set (M15-7): MiLaSi writes a flag; a file from elsewhere with 2 or 3 koma values is taken as folk music.
  const flagged = findChildren(findChild(findChild(root, 'identification') ?? EMPTY, 'miscellaneous') ?? EMPTY, 'miscellaneous-field').some((f) => f.attrs.name === 'milasi-sign-set' && str(f) === 'folk');
  const detected = !flagged && hasFolkOnlyAlter(root);
  const folk = flagged || detected;
  const komaReminder = findChildren(findChild(findChild(root, 'identification') ?? EMPTY, 'miscellaneous') ?? EMPTY, 'miscellaneous-field').some((f) => f.attrs.name === 'milasi-koma-reminder' && str(f) === 'true');
  if (detected) rep.add('sign-set-detected');
  const symbtr = isSymbTr(text);
  const rawParts = partEls.map((p, i) => readPart(p, i + 1, rep, i === 0, folk, symbtr));
  const measureCount = Math.max(...rawParts.map((p) => p.measures.length));
  if (measureCount === 0) throw new MusicXmlImportError('The file has no measures');
  if (rawParts.some((p) => p.measures.length !== measureCount)) rep.add('measure-count-differs');

  const lead = rawParts[0];
  const keyPartFound = rawParts.findIndex((p) => !p.transposition);
  const keyPart = keyPartFound >= 0 ? keyPartFound : 0;
  const measures: MeasureDef[] = [];
  const lengths: number[] = [];
  let key = 0;
  let keyAlters: KeyAlters | undefined;
  let time = { num: 4, den: 4 };
  let timeDisplay: TimeSigDisplay | undefined;
  for (let i = 0; i < measureCount; i++) {
    const rm = lead.measures[i];
    // The concert key comes from the first part that does not transpose (its key is concert); with only transposing
    // parts it is the first part's written key moved back by its interval (M9b-5).
    const written = rawParts[keyPart].measures[i]?.keySig;
    if (written !== undefined) {
      key = concertKeyFifths(written, rawParts[keyPart].transposition);
      keyAlters = rawParts[keyPart].measures[i]?.keyAlters;
    }
    if (rm?.time) {
      time = { num: rm.time.num, den: rm.time.den };
      timeDisplay = rm.time.display;
    } else if (i === 0) rep.add('time-missing');
    const nominal = measureTicks(time);
    const content = Math.max(0, ...rawParts.map((p) => p.measures[i]?.contentTicks ?? 0));
    let actual: number | undefined;
    if (content > nominal) {
      rep.add('measure-overfull', `${i + 1}`);
      actual = content;
    } else if (content > 0 && content < nominal && (i === 0 || rm?.implicit)) actual = content;
    lengths.push(actual ?? nominal);
    const rehearsal = rm?.rehearsal ?? rawParts.find((p) => p.measures[i]?.rehearsal)?.measures[i]?.rehearsal;
    const m = {
      id: newId(),
      timeSig: { ...time },
      ...(timeDisplay ? { timeSigDisplay: timeDisplay } : {}),
      keySig: key,
      ...(keyAlters ? { keyAlters: { ...keyAlters } } : {}),
      ...(rm?.tempo ? { tempo: rm.tempo } : {}),
      ...(rehearsal ? { rehearsal } : {}),
      ...(actual !== undefined ? { actualTicks: actual } : {}),
      ...(rm?.endBarline ? { endBarline: rm.endBarline } : {}),
      ...(rm?.repeatStart ? { repeatStart: true } : {}),
      ...(rm?.repeatEnd ? { repeatEnd: true } : {}),
      ...(i > 0 && rm?.pageBreak ? { pageBreakBefore: true } : {}),
      ...(i > 0 && !rm?.pageBreak && rm?.systemBreak ? { systemBreakBefore: true } : {}),
    } as MeasureDef;
    const common = timeDisplay === 'common' && time.num === 4 && time.den === 4;
    const cut = timeDisplay === 'cut' && time.num === 2 && time.den === 2;
    if (timeDisplay && !common && !cut) delete m.timeSigDisplay;
    measures.push(m);
  }
  let voltaNo: number | undefined;
  lead.measures.forEach((rm, i) => {
    for (const e of rm.endings) if (e.type === 'start') voltaNo = e.number;
    if (voltaNo !== undefined) {
      if (voltaNo === 1 || voltaNo === 2) measures[i].volta = { number: voltaNo };
      else rep.add('volta-number-unsupported', `${i + 1}`, String(voltaNo));
    }
    if (rm.endings.some((e) => e.type === 'stop' || e.type === 'discontinue')) voltaNo = undefined;
  });

  const usedChannels: number[] = [];
  const parts: Part[] = [];
  rawParts.forEach((rp, pi) => {
    const info: PartInfo = infos.find((x) => x.id === rp.id) ?? infos[pi] ?? { id: rp.id, name: '', abbreviation: '', instrumentName: '', unpitchedKeys: new Map() };
    const name = info.name || `Part ${pi + 1}`;
    const instrument = findInstrumentInCatalogue(name)?.id ?? findInstrumentInCatalogue(info.instrumentName)?.id ?? 'default';
    let channel = info.midiChannel;
    if (channel === undefined || usedChannels.includes(channel)) channel = nextFreeChannel(usedChannels);
    usedChannels.push(channel);

    // Percussion staff (M15-9): one sound in the part makes a drum part; several sounds, or none known, leave the notes out
    let drumKey: number | undefined;
    if (rp.unpitchedIds.size > 0) {
      const only = rp.unpitchedIds.size === 1 ? [...rp.unpitchedIds][0] : undefined;
      drumKey = only !== undefined ? (info.unpitchedKeys.get(only) ?? (only === '' && info.unpitchedKeys.size === 1 ? [...info.unpitchedKeys.values()][0] : undefined)) : undefined;
      if (drumKey === undefined) {
        for (const rm of rp.measures) {
          for (const ev of rm.events) if (ev.unpitched) rep.add('unpitched-notes', `${pi + 1}`);
          rm.events = rm.events.filter((e) => !e.unpitched);
        }
      } else channel = 9;
    }

    const voiceMaps: Array<Map<string, number>> = [];
    for (let s = 1; s <= rp.staffCount; s++) {
      const used = new Set<string>();
      for (const rm of rp.measures) for (const ev of rm.events) if (ev.staffNo === s) used.add(ev.voiceNo);
      const sorted = [...used].sort((a, b) => Number(a) - Number(b) || a.localeCompare(b));
      const map = new Map<string, number>();
      sorted.forEach((v, i) => {
        if (i < 4) map.set(v, i + 1);
        else rep.add('too-many-voices', `${pi + 1}`, v);
      });
      voiceMaps.push(map);
    }

    const staves: Staff[] = [];
    for (let s = 1; s <= rp.staffCount; s++) {
      const staff = { id: newId(), clef: { sign: 'G', line: 2 }, measures: {}, slurs: [] } as unknown as Staff;
      const initial = rp.measures[0]?.clefs.find((c) => c.staffNo === s && c.tick === 0);
      if (initial) staff.clef = initial.clef;
      else if (rp.staffCount > 1 && s === 2) staff.clef = { sign: 'F', line: 4 } as Clef;
      const changes: ClefChange[] = [];
      rp.measures.forEach((rm, mi) => {
        if (mi >= measureCount) return;
        for (const c of rm.clefs) {
          if (c.staffNo !== s || (mi === 0 && c.tick === 0)) continue;
          if (c.tick >= lengths[mi]) rep.add('clef-change-outside', `${pi + 1}:${mi + 1}`);
          else changes.push({ measureId: measures[mi].id, tick: c.tick, clef: c.clef } as ClefChange);
        }
      });
      if (changes.length > 0) staff.clefChanges = changes;
      staves.push(staff);
    }

    for (let mi = 0; mi < measureCount; mi++) {
      const rm = rp.measures[mi];
      staves.forEach((staff, si) => {
        const map = voiceMaps[si];
        const voices: Voice[] = [];
        for (let v = 1; v <= 4; v++) {
          const evs = rm ? rm.events.filter((e) => e.staffNo === si + 1 && map.get(e.voiceNo) === v) : [];
          if (v > 1 && evs.length === 0) continue;
          voices.push({ id: newId(), voiceIndex: v, events: buildVoice(evs, lengths[mi], rep, `${pi + 1}:${rm?.attrNumber ?? mi + 1}`) } as Voice);
        }
        staff.measures[measures[mi].id] = { voices };
      });
    }
    resolveSpans(rp, staves, measures, lengths, rep, pi + 1);
    const part = { id: newId(), name, staves, instrument, midiChannel: channel, shortName: info.abbreviation || resolveShortName(name), ...(rp.transposition ? { transposition: rp.transposition } : {}), ...(drumKey !== undefined ? { drumKey } : {}) } as Part;
    // M13-3b: keep the sound the file asks for, unless it is the one MiLaSi would choose anyway.
    if (info.midiProgram !== undefined && info.midiProgram !== autoProgram(part) && (ownFile || info.midiProgram !== 0)) part.sound = info.midiProgram;
    if (info.pan !== undefined && info.pan !== 0) part.pan = info.pan;
    parts.push(part);
  });

  const groups: StaffGroup[] = [];
  for (const g of groupSpecs.values()) {
    const end = g.end ?? parts.length - 1;
    if (g.start >= parts.length) continue;
    const ids = parts.slice(g.start, end + 1).map((p) => p.id);
    const bracket = g.symbol === 'brace' ? 'brace' : g.symbol === 'bracket' || g.symbol === 'square' ? 'bracket' : 'none';
    const barlineSpan = g.barline === 'no' ? 'individual' : g.barline === 'Mensurstrich' ? 'mensurstrich' : 'through';
    groups.push({ id: newId(), ...(g.name ? { name: g.name } : {}), partIds: ids, bracket, barlineSpan } as unknown as StaffGroup);
  }

  const credit = (type: string): string => {
    for (const c of findChildren(root, 'credit')) {
      if (findChildren(c, 'credit-type').some((t) => str(t) === type)) {
        const w = findChild(c, 'credit-words');
        if (w) return str(w);
      }
    }
    return '';
  };
  const identification = findChild(root, 'identification');
  const creator = (type: string): string => {
    for (const c of identification ? findChildren(identification, 'creator') : []) if (c.attrs.type === type) return str(c);
    return '';
  };
  const title = str(findChild(findChild(root, 'work') ?? EMPTY, 'work-title')) || str(findChild(root, 'movement-title')) || credit('title') || 'Untitled Score';
  const subtitle = credit('subtitle');
  const tuningField = findChildren(findChild(identification ?? EMPTY, 'miscellaneous') ?? EMPTY, 'miscellaneous-field').find((f) => f.attrs.name === 'milasi-tuning');
  const tuning = tuningField && str(tuningField) === 'aeu' ? ('aeu' as const) : undefined;
  const arranger = creator('arranger') || credit('arranger');
  const score = {
    schemaVersion: 7,
    id: newId(),
    meta: { title, composer: creator('composer') || credit('composer'), ...(subtitle ? { subtitle } : {}), ...(arranger ? { arranger } : {}), ...(tuning ? { tuning } : {}), ...(folk ? { signSet: 'folk' as const } : {}), ...(komaReminder ? { komaReminder: true as const } : {}) },
    parts,
    measures,
    groups,
    overrides: {},
  } as unknown as Score;
  const pageSetup = pageSetupFrom(findChild(root, 'defaults'), rep);
  if (pageSetup) score.pageSetup = pageSetup;

  // A file with koma signs and no tuning of its own: the plain sharp and flat stay a semitone; tell the owner (M15-8)
  if (!tuning) {
    const hasKoma =
      measures.some((m) => m.keyAlters !== undefined) ||
      parts.some((pt) => pt.staves.some((st) => Object.values(st.measures).some((sm) => sm.voices.some((v) => v.events.some((e) => e.kind === 'note' && e.pitches.some((p) => alterToKoma(p.alter) !== undefined))))));
    if (hasKoma) rep.add('tuning-hint');
  }

  for (const p of validateScore(score) as Array<{ severity?: string; code?: string }>) {
    if (p.severity === 'error') rep.add('invalid-result', undefined, p.code);
  }
  return { score, issues: rep.list() };
}

function decodeText(bytes: Uint8Array): string {
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  return new TextDecoder('utf-8').decode(bytes);
}

/**
 * Imports a file by its content, never by its name: a ZIP container (.mxl) or plain XML text (.musicxml, .xml).
 * The container names its main file in META-INF/container.xml; without it the first XML file is used.
 */
export async function importMusicXmlBytes(bytes: Uint8Array): Promise<ImportResult> {
  const isZip = bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (!isZip) return importMusicXml(decodeText(bytes));
  let entries;
  try {
    entries = await readZip(bytes);
  } catch (e) {
    if (e instanceof ZipError) throw new MusicXmlImportError(`The compressed file cannot be read: ${e.message}`);
    throw e;
  }
  const find = (name: string) => entries.find((x) => x.name === name);
  let rootName: string | undefined;
  const container = find('META-INF/container.xml');
  if (container) {
    try {
      const doc = parseXml(decodeText(container.data));
      const rootfile = findChildren(findChild(doc, 'rootfiles') ?? EMPTY, 'rootfile')[0];
      rootName = rootfile?.attrs['full-path'];
    } catch {
      rootName = undefined;
    }
  }
  const main = (rootName ? find(rootName) : undefined) ?? entries.find((x) => /\.(xml|musicxml)$/i.test(x.name) && !x.name.startsWith('META-INF/'));
  if (!main) throw new MusicXmlImportError('The compressed file contains no MusicXML score');
  return importMusicXml(decodeText(main.data));
}
