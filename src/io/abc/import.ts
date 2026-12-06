// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * ABC import (M9-7): ABC 2.1, one tune. Pure: text in, a Score and a report out.
 * What MiLaSi cannot hold (chord symbols, segno, directives, ...) is counted in the report, never dropped silently.
 * See docs/design/m9-musicxml.md section 12.
 */
import type { BowingType, ChordSymbol, Clef, Finger, GraceNote, Hairpin, Id, MeasureDef, NoteEvent, Part, PitchStep, Score, ScoreEvent, Slur, Staff, TextMark, TimeSigDisplay, Voice } from '../../core/model';
import { MAX_TEXT_MARK_LENGTH, MAX_TEXT_MARKS } from '../../core/model';
import { isValidFinger, parseChordSymbol } from '../../core/chordSymbol';
import { getPitchMidi } from '../../core/pitch';
import { COMMON_TEXT_EXPRESSIONS, normalizeTextMarks } from '../../core/textMarks';
import { nextFreeChannel } from '../../core/ensemble';
import { newId } from '../../core/factory';
import { resolveShortName } from '../../core/instruments';
import { decomposeTicksToRests, measureTicks } from '../../core/time';
import { validateScore } from '../../core/validate';
import { applyKomaData } from './komaData';
import { type ImportResult, Reporter, restEvent, rhythmFor, type Tuplet } from '../musicxml/import';

export class AbcImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AbcImportError';
  }
}

const MAX_CHARS = 4 * 1024 * 1024;
const MAX_VOICES = 32;
const MAX_MEASURES = 20000;
const WHOLE = 3840;

type Frac = [number, number];
const SHARPS = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
const FLATS = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];
const alterFor = (step: string, fifths: number): number => (fifths > 0 && SHARPS.indexOf(step) < fifths ? 1 : fifths < 0 && FLATS.indexOf(step) < -fifths ? -1 : 0);
const TONIC_FIFTHS: Record<string, number> = { F: -1, C: 0, G: 1, D: 2, A: 3, E: 4, B: 5 };
const MODE_OFFSET: Record<string, number> = { maj: 0, ion: 0, mix: -1, dor: -2, min: -3, aeo: -3, phr: -4, lyd: 1, loc: -5, m: -3 };

interface Pending {
  articulations: string[];
  ornament?: NoteEvent['ornament'];
  fermata?: 'above' | 'below';
  phraseMark?: 'breath' | 'caesura';
  dynamic?: string;
  hairStart?: 'crescendo' | 'diminuendo';
  hairEnd?: boolean;
  bowing?: BowingType;
  texts: TextMark[];
  chordSymbol?: ChordSymbol;
  finger?: Finger;
}

interface RawMeasure {
  events: ScoreEvent[];
  ticks: number;
  wholeRest: boolean;
  time: { num: number; den: number };
  display?: TimeSigDisplay;
  key: number;
  tempo?: MeasureDef['tempo'];
  repeatStart: boolean;
  repeatEnd: boolean;
  endBarline?: 'double' | 'final';
  endingStart?: number;
}

interface VoiceState {
  id: string;
  name: string;
  shortName: string;
  clef: Clef;
  measures: RawMeasure[];
  cur: ScoreEvent[];
  curTicks: number;
  acc: Map<string, number>;
  tupLeft: number;
  tup?: Tuplet;
  pendingSlurs: number;
  slurStack: Id[];
  slurs: Array<[Id, Id]>;
  hairpins: Hairpin[];
  openHair?: { type: 'crescendo' | 'diminuendo'; startId: Id };
  graces: GraceNote[];
  pending: Pending;
  lastNote?: NoteEvent;
  lastId?: Id;
  lineNotes: Array<{ ev: NoteEvent; bar: number }>;
  bar: number;
  verse: number;
  pendingRepeatStart: boolean;
  pendingEnding?: number;
  pendingTempo?: MeasureDef['tempo'];
  mul: Frac;
  clefChanges: Array<{ bar: number; tick: number; clef: Clef }>;
}

const freshPending = (): Pending => ({ articulations: [], texts: [] });
const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b));

function keyFifths(text: string, rep: Reporter): { fifths: number | undefined; clef?: string } {
  const tokens = text.trim().split(/\s+/).filter((t) => t !== '');
  let clef: string | undefined;
  const plain: string[] = [];
  for (const t of tokens) {
    if (t.startsWith('clef=')) clef = t.slice(5).toLowerCase();
    else if (t.includes('=')) continue;
    else if (/^(exp|\^|_|=)/i.test(t) && plain.length > 0) rep.add('abc-key-accidentals');
    else plain.push(t);
  }
  if (plain.length === 0 && clef) return { fifths: undefined, clef };
  const head = plain[0] ?? 'C';
  if (/^(none|hp|hp\.?)$/i.test(head)) return { fifths: 0, clef };
  const m = /^([A-G])([#b]?)([A-Za-z]*)$/.exec(head);
  if (!m) {
    rep.add('abc-key-unknown', undefined, head);
    return { fifths: 0, clef };
  }
  let modeText = m[3].toLowerCase();
  if (modeText === '' && plain[1] && /^(maj|min|ion|dor|phr|lyd|mix|loc|aeo|m$)/i.test(plain[1])) modeText = plain[1].toLowerCase();
  const modeKey = modeText === '' ? 'maj' : modeText === 'm' ? 'm' : modeText.slice(0, 3);
  const offset = MODE_OFFSET[modeKey];
  if (offset === undefined) rep.add('abc-key-unknown', undefined, head);
  let fifths = TONIC_FIFTHS[m[1]] + (m[2] === '#' ? 7 : m[2] === 'b' ? -7 : 0) + (offset ?? 0);
  if (fifths > 7 || fifths < -7) {
    rep.add('abc-key-extreme', undefined, head);
    fifths = Math.max(-7, Math.min(7, fifths));
  }
  return { fifths, clef };
}

function clefFrom(name: string | undefined, rep: Reporter): Clef {
  const n = (name ?? 'treble').toLowerCase();
  const shift = /-8$/.test(n) ? -1 : /\+8$/.test(n) ? 1 : 0;
  const base = n.replace(/[-+]8$/, '');
  let clef: Clef;
  if (base === 'bass') clef = { sign: 'F', line: 4 } as Clef;
  else if (base === 'alto') clef = { sign: 'C', line: 3 } as Clef;
  else if (base === 'tenor') clef = { sign: 'C', line: 4 } as Clef;
  else {
    if (base !== 'treble' && base !== 'G' && base !== 'g' && base !== 'none') rep.add('abc-clef-unknown', undefined, n);
    clef = { sign: 'G', line: 2 } as Clef;
  }
  if (shift !== 0 && clef.sign !== 'C') (clef as { octaveShift?: number }).octaveShift = shift;
  return clef;
}

function parseMeter(text: string): { num: number; den: number; display?: TimeSigDisplay } | undefined {
  const t = text.trim();
  if (t === 'C') return { num: 4, den: 4, display: 'common' };
  if (t === 'C|') return { num: 2, den: 2, display: 'cut' };
  const m = /^\(?([\d+ ]+)\)?\/(\d+)$/.exec(t);
  if (!m) return undefined;
  const num = m[1].split('+').reduce((s, x) => s + (Number(x) || 0), 0);
  const den = Number(m[2]);
  return num > 0 && den > 0 && Number.isInteger(num) ? { num, den } : undefined;
}

function parseTempo(text: string): MeasureDef['tempo'] | undefined {
  const quoted = /"([^"]*)"/.exec(text);
  const rest = text.replace(/"[^"]*"/g, ' ');
  const m = /(?:(\d+)\/(\d+)\s*=\s*)?(\d+(?:\.\d+)?)/.exec(rest);
  const textOnly = quoted?.[1]?.trim();
  if (!m) return textOnly ? undefined : undefined;
  const bpm = Number(m[3]);
  if (!(bpm > 0)) return undefined;
  const beatUnit = m[1] && m[2] ? (Number(m[1]) / Number(m[2])) * 4 : 1;
  return { bpm, beatUnit, ...(textOnly ? { tempoText: textOnly } : {}) } as MeasureDef['tempo'];
}

function newVoice(id: string, name: string, shortName: string, clef: Clef): VoiceState {
  return {
    id, name, shortName, clef, measures: [], cur: [], curTicks: 0, acc: new Map(), tupLeft: 0, pendingSlurs: 0, slurStack: [], slurs: [], hairpins: [],
    graces: [], pending: freshPending(), lineNotes: [], bar: 0, verse: 0, pendingRepeatStart: false, mul: [1, 1], clefChanges: [],
  };
}

const DYNAMICS: Record<string, string> = { p: 'p', pp: 'pp', mp: 'mp', mf: 'mf', f: 'f', ff: 'ff', sfz: 'sfz', fp: 'fp', ppp: 'pp', fff: 'ff' };

interface Ctx {
  rep: Reporter;
  time: { num: number; den: number };
  display?: TimeSigDisplay;
  key: number;
  unit: Frac;
  voices: VoiceState[];
  cur: VoiceState;
  lead: VoiceState | undefined;
}

const lticks = (c: Ctx): number => (WHOLE * c.unit[0]) / c.unit[1];

function closeMeasure(c: Ctx, v: VoiceState, flags: { repeatEnd?: boolean; endBarline?: 'double' | 'final' }): void {
  if (v.cur.length === 0) {
    const prev = v.measures[v.measures.length - 1];
    if (prev) {
      if (flags.repeatEnd) prev.repeatEnd = true;
      if (flags.endBarline) prev.endBarline = flags.endBarline;
    }
    return;
  }
  if (v.measures.length >= MAX_MEASURES) throw new AbcImportError('Too many measures');
  v.measures.push({
    events: v.cur, ticks: v.curTicks, wholeRest: false, time: { ...c.time }, display: c.display, key: c.key, tempo: v.pendingTempo,
    repeatStart: v.pendingRepeatStart, repeatEnd: Boolean(flags.repeatEnd), endBarline: flags.endBarline, endingStart: v.pendingEnding,
  });
  v.cur = [];
  v.curTicks = 0;
  v.acc.clear();
  v.pendingRepeatStart = false;
  v.pendingEnding = undefined;
  v.pendingTempo = undefined;
  v.bar++;
}

function addEvents(c: Ctx, v: VoiceState, pitches: Array<{ step: PitchStep; octave: number; alter: number; tied: boolean }> | null, ticks: number, tuplet: Tuplet | undefined, where: string): NoteEvent | undefined {
  if (!(ticks > 0)) {
    c.rep.add('abc-zero-duration', where);
    return undefined;
  }
  const r = rhythmFor(ticks, '', 0, tuplet);
  const pieces = r ? [{ baseType: r.baseType, dots: r.dots, duration: ticks, tuplet: r.tuplet }] : decomposeTicksToRests(ticks).map((d) => ({ baseType: d.baseType, dots: d.dots, duration: d.duration, tuplet: undefined as Tuplet | undefined }));
  if (!r) c.rep.add('abc-duration-tied', where);
  if (!pitches) {
    for (const p of pieces) v.cur.push({ kind: 'rest', id: newId(), baseType: p.baseType, dots: p.dots, duration: p.duration, ...(p.tuplet ? { tuplet: p.tuplet } : {}), ...(v.pending.fermata ? { fermata: v.pending.fermata } : {}), ...(v.pending.texts.length > 0 && p === pieces[0] ? { texts: v.pending.texts } : {}), ...(v.pending.chordSymbol && p === pieces[0] ? { chordSymbol: v.pending.chordSymbol } : {}) } as ScoreEvent);
    if (v.pending.finger !== undefined) c.rep.add('fingering-unsupported', where, String(v.pending.finger));
    v.curTicks += ticks;
    v.pending = freshPending();
    v.graces = [];
    return undefined;
  }
  let first: NoteEvent | undefined;
  // a finger in ABC belongs to the note; for a chord to its top tone
  let topIndex = 0;
  pitches.forEach((q, qi) => {
    if (getPitchMidi(q) > getPitchMidi(pitches[topIndex])) topIndex = qi;
  });
  const tiedEnd = pitches.some((p) => p.tied);
  pieces.forEach((p, i) => {
    const tied = i < pieces.length - 1 || tiedEnd;
    const pend = v.pending;
    const ev = {
      kind: 'note', id: newId(), baseType: p.baseType, dots: p.dots, duration: p.duration, ...(p.tuplet ? { tuplet: p.tuplet } : {}),
      pitches: pitches.map((q, qi) => ({ step: q.step, octave: q.octave, alter: q.alter, ...(tied && (i < pieces.length - 1 || q.tied) ? { tiedToNext: true } : {}), ...(i === 0 && pend.finger !== undefined && qi === topIndex ? { fingering: pend.finger } : {}) })),
      articulations: i === 0 ? pend.articulations : [],
      ...(i === 0 && pend.dynamic ? { dynamic: pend.dynamic } : {}),
      ...(i === 0 && pend.bowing ? { bowing: pend.bowing } : {}),
      ...(i === 0 && pend.texts.length > 0 ? { texts: pend.texts } : {}),
      ...(i === 0 && pend.chordSymbol ? { chordSymbol: pend.chordSymbol } : {}),
      ...(i === 0 && pend.ornament ? { ornament: pend.ornament } : {}),
      ...(i === 0 && pend.fermata ? { fermata: pend.fermata } : {}),
      ...(i === 0 && pend.phraseMark ? { phraseMark: pend.phraseMark } : {}),
      ...(i === 0 && v.graces.length > 0 ? { graces: v.graces.slice(0, 4) } : {}),
      ...(tied ? { tiedToNext: true } : {}),
    } as unknown as NoteEvent;
    if (i === 0) first = ev;
    v.cur.push(ev);
  });
  v.curTicks += ticks;
  if (first) {
    for (let k = 0; k < v.pendingSlurs; k++) v.slurStack.push(first.id);
    v.pendingSlurs = 0;
    if (v.pending.hairStart) v.openHair = { type: v.pending.hairStart, startId: first.id };
    if (v.pending.hairEnd) {
      if (v.openHair && v.openHair.startId !== first.id) v.hairpins.push({ id: newId(), type: v.openHair.type, startEventId: v.openHair.startId, endEventId: first.id } as Hairpin);
      else c.rep.add('abc-hairpin-unmatched', where);
      v.openHair = undefined;
    }
    v.lastNote = first;
    v.lastId = first.id;
    v.lineNotes.push({ ev: first, bar: v.bar });
  }
  v.pending = freshPending();
  v.graces = [];
  return first;
}

function applyField(c: Ctx, letter: string, value: string, where: string): void {
  const rep = c.rep;
  if (letter === 'M') {
    const m = parseMeter(value);
    if (m) {
      c.time = { num: m.num, den: m.den };
      c.display = m.display;
    } else if (!/^none$/i.test(value.trim())) rep.add('abc-meter-unknown', where, value.trim());
  } else if (letter === 'L') {
    const m = /^(\d+)\/(\d+)$/.exec(value.trim());
    if (m && Number(m[1]) > 0 && Number(m[2]) > 0) c.unit = [Number(m[1]), Number(m[2])];
    else rep.add('abc-unit-unknown', where, value.trim());
  } else if (letter === 'Q') {
    const t = parseTempo(value);
    if (t) c.cur.pendingTempo = t;
    else rep.add('abc-tempo-unknown', where, value.trim());
  } else if (letter === 'K') {
    const k = keyFifths(value, rep);
    if (k.fifths !== undefined) c.key = k.fifths;
    if (k.clef) {
      const clef = clefFrom(k.clef, rep);
      const v = c.cur;
      if (v.measures.length === 0 && v.cur.length === 0) v.clef = clef;
      else v.clefChanges.push({ bar: v.measures.length, tick: v.curTicks, clef });
    }
  } else if (letter === 'V' || letter === 'T' || letter === 'C' || letter === 'X') {
    // handled by the caller
  } else if (letter === 'r' || letter === 'I' || letter === 'N' || letter === 'H') {
    // remarks and notes have no musical meaning
  } else {
    rep.add('abc-field-ignored', where, letter);
  }
}

function lyricsLine(c: Ctx, v: VoiceState, text: string): void {
  v.verse++;
  if (v.verse > 8) {
    c.rep.add('abc-lyric-verse-limit');
    return;
  }
  type Item = 'bar' | 'skip' | { text: string; hyphen: boolean; ext: boolean };
  const items: Item[] = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === ' ' || ch === '\t') i++;
    else if (ch === '|') { items.push('bar'); i++; }
    else if (ch === '*') { items.push('skip'); i++; }
    else if (ch === '_') {
      const last = items[items.length - 1];
      if (last && typeof last === 'object') last.ext = true;
      i++;
    } else if (ch === '-') {
      const last = items[items.length - 1];
      if (last && typeof last === 'object') last.hyphen = true;
      i++;
    } else {
      let s = '';
      while (i < text.length && !' \t-_*|'.includes(text[i])) {
        if (text[i] === '\\' && text[i + 1] === '-') { s += '-'; i += 2; }
        else { s += text[i] === '~' ? ' ' : text[i]; i++; }
      }
      items.push({ text: s, hyphen: false, ext: false });
    }
  }
  let ptr = 0;
  for (const it of items) {
    if (it === 'bar') {
      if (ptr > 0 && ptr < v.lineNotes.length && v.lineNotes[ptr].bar === v.lineNotes[ptr - 1].bar) {
        const b = v.lineNotes[ptr].bar;
        while (ptr < v.lineNotes.length && v.lineNotes[ptr].bar === b) ptr++;
      }
    } else if (it === 'skip') ptr++;
    else {
      const target = v.lineNotes[ptr];
      if (!target) {
        c.rep.add('abc-lyrics-too-long');
        break;
      }
      const txt = it.text + (it.hyphen ? '-' : it.ext ? '_' : '');
      if (it.text !== '') {
        const ev = target.ev as unknown as { lyrics?: Array<{ verse: number; text: string }> };
        (ev.lyrics ??= []).push({ verse: v.verse, text: txt });
      }
      ptr++;
    }
  }
}

/**
 * A quoted string before a note (M10): `"^text"` and `"_text"` (also `<`, `>` and `@`, placed above) are text marks of the next
 * event; anything else is a chord symbol of the next event (M12). A text that is a known expression keeps its style (pizz. is technique).
 */
function annotation(c: Ctx, v: VoiceState, body: string, where: string): void {
  const lead = body[0];
  if (lead !== '^' && lead !== '_' && lead !== '<' && lead !== '>' && lead !== '@') {
    const symbol = parseChordSymbol(body);
    if (!symbol) return;
    // a second symbol for the same event has no place
    if (v.pending.chordSymbol) c.rep.add('chord-symbol-unattached', where, body);
    else v.pending.chordSymbol = symbol;
    return;
  }
  const raw = body.slice(1);
  const known = COMMON_TEXT_EXPRESSIONS.find((e) => e.text.toLowerCase() === raw.trim().toLowerCase());
  const marks = normalizeTextMarks([{ text: raw, style: known?.style ?? 'expression', placement: lead === '_' ? 'below' : 'above' }]);
  if (!marks) return;
  if (Array.from(raw.trim()).length > MAX_TEXT_MARK_LENGTH) c.rep.add('abc-text-shortened', where, marks[0].text);
  if (v.pending.texts.length >= MAX_TEXT_MARKS) c.rep.add('abc-text-limit', where, marks[0].text);
  else v.pending.texts.push(marks[0]);
}

function decoration(c: Ctx, v: VoiceState, name: string, where: string): void {
  const p = v.pending;
  const n = name.toLowerCase();
  if (/^[0-5]$/.test(name) && isValidFinger(Number(name))) p.finger = Number(name) as Finger;
  else if (n === 'staccato' || n === '.') p.articulations.push('staccato');
  else if (n === 'accent' || n === '>' || n === 'emphasis') p.articulations.push('accent');
  else if (n === 'tenuto') p.articulations.push('tenuto');
  else if (n === 'marcato' || n === '^') p.articulations.push('marcato');
  else if (n === 'trill') p.ornament = 'trill';
  else if (n === 'mordent' || n === 'lowermordent') p.ornament = 'mordent';
  else if (n === 'uppermordent' || n === 'pralltriller') p.ornament = 'invertedMordent';
  else if (n === 'turn') p.ornament = 'turn';
  else if (n === 'fermata') p.fermata = 'above';
  else if (n === 'invertedfermata') p.fermata = 'below';
  else if (n === 'breath') p.phraseMark = 'breath';
  else if (n === 'downbow') p.bowing = 'down';
  else if (n === 'upbow') p.bowing = 'up';
  else if (DYNAMICS[name]) {
    if (DYNAMICS[name] !== name) c.rep.add('abc-dynamic-mapped', where, name);
    p.dynamic = DYNAMICS[name];
  } else if (n === 'crescendo(' || n === '<(') p.hairStart = 'crescendo';
  else if (n === 'diminuendo(' || n === '>(') p.hairStart = 'diminuendo';
  else if (n === 'crescendo)' || n === '<)' || n === 'diminuendo)' || n === '>)') p.hairEnd = true;
  else c.rep.add('abc-decoration-unsupported', where, name);
}

const PITCH_RE = /(\^\^|\^|__|_|=)?([A-Ga-g])([',]*)/y;
const LENGTH_RE = /(\d*)(\/*)(\d*)/y;
const BAR_RE = /(:\|\]|:\|\||:\|:|:\||\|:|::|\|\||\|\]|\[\||\|)/y;

function readLength(s: string, i: number): { frac: Frac; end: number } {
  LENGTH_RE.lastIndex = i;
  const m = LENGTH_RE.exec(s);
  if (!m || m[0] === '') return { frac: [1, 1], end: i };
  const pre = m[1] === '' ? 1 : Math.min(Number(m[1]), 1 << 20);
  if (m[2] === '') return { frac: [pre, 1], end: i + m[0].length };
  const den = m[3] !== '' ? Math.min(Number(m[3]), 1 << 20) : 2 ** Math.min(m[2].length, 20);
  return { frac: [pre, Math.max(1, den)], end: i + m[0].length };
}

function parseMusicLine(c: Ctx, v: VoiceState, s: string, where: string): void {
  const rep = c.rep;
  let i = 0;
  const readPitch = (): { step: PitchStep; octave: number; alter: number } | undefined => {
    PITCH_RE.lastIndex = i;
    const r = PITCH_RE.exec(s);
    if (!r) return undefined;
    i += r[0].length;
    const step = r[2].toUpperCase() as PitchStep;
    let octave = r[2] === r[2].toUpperCase() ? 4 : 5;
    for (const ch of r[3]) octave += ch === "'" ? 1 : -1;
    const key = `${step}${octave}`;
    let alter: number;
    if (r[1]) {
      alter = r[1] === '^^' ? 2 : r[1] === '^' ? 1 : r[1] === '__' ? -2 : r[1] === '_' ? -1 : 0;
      v.acc.set(key, alter);
    } else alter = v.acc.get(key) ?? alterFor(step, c.key);
    return { step, octave, alter };
  };
  const emit = (pitches: Array<{ step: PitchStep; octave: number; alter: number; tied: boolean }> | null, len: Frac): void => {
    let [n, d] = [len[0] * v.mul[0], len[1] * v.mul[1]];
    v.mul = [1, 1];
    const broken = /\s*([<>]+)/y;
    broken.lastIndex = i;
    const b = broken.exec(s);
    if (b) {
      const cnt = Math.min(b[1].length, 4);
      const long = 2 ** (cnt + 1) - 1;
      const short = 1;
      const den = 2 ** cnt;
      if (b[1][0] === '>') {
        n *= long;
        d *= den;
        v.mul = [short, den];
      } else {
        n *= short;
        d *= den;
        v.mul = [long, den];
      }
      i += b[0].length;
    }
    const g = gcd(n, d) || 1;
    [n, d] = [n / g, d / g];
    let ticks = (lticks(c) * n) / d;
    let tuplet: Tuplet | undefined;
    if (v.tupLeft > 0 && v.tup) {
      tuplet = v.tup;
      ticks = (ticks * tuplet.normal) / tuplet.actual;
      v.tupLeft--;
    }
    if (!Number.isInteger(ticks)) {
      rep.add('abc-duration-rounded', where);
      ticks = Math.round(ticks);
    }
    addEvents(c, v, pitches, ticks, tuplet, where);
  };
  while (i < s.length) {
    const ch = s[i];
    if (ch === ' ' || ch === '\t' || ch === '\\' || ch === '`') i++;
    else if (ch === '%') break;
    else if (ch === '"') {
      const end = s.indexOf('"', i + 1);
      annotation(c, v, s.slice(i + 1, end < 0 ? undefined : end), where);
      i = end < 0 ? s.length : end + 1;
    } else if (ch === '!' || (ch === '+' && /^\+[a-zA-Z()<>]+\+/.test(s.slice(i)))) {
      const end = s.indexOf(ch, i + 1);
      if (end < 0) {
        rep.add('abc-char-ignored', where);
        i++;
      } else {
        decoration(c, v, s.slice(i + 1, end), where);
        i = end + 1;
      }
    } else if (ch === '.') { v.pending.articulations.push('staccato'); i++; }
    else if (ch === 'T') { v.pending.ornament = 'trill'; i++; }
    else if (ch === 'M') { v.pending.ornament = 'mordent'; i++; }
    else if (ch === 'P') { v.pending.ornament = 'invertedMordent'; i++; }
    else if (ch === 'H') { v.pending.fermata = 'above'; i++; }
    else if (ch === 'L') { v.pending.articulations.push('accent'); i++; }
    else if (ch === 'u') { v.pending.bowing = 'up'; i++; }
    else if (ch === 'v') { v.pending.bowing = 'down'; i++; }
    else if (ch === '~' || ch === 'S' || ch === 'O') { rep.add('abc-decoration-unsupported', where, ch); i++; }
    else if (ch === '{') {
      const end = s.indexOf('}', i);
      const inner = s.slice(i + 1, end < 0 ? s.length : end);
      const slash = inner.startsWith('/');
      const save = i;
      i = save + 1 + (slash ? 1 : 0);
      const stop = end < 0 ? s.length : end;
      while (i < stop) {
        const p = readPitch();
        if (!p) { i++; continue; }
        const { frac, end: e } = readLength(s, i);
        i = e;
        const t = (lticks(c) * frac[0]) / frac[1];
        if (v.graces.length < 4) v.graces.push({ kind: slash ? 'acciaccatura' : 'appoggiatura', pitch: { step: p.step, octave: p.octave, alter: p.alter }, baseType: t <= WHOLE / 32 ? '32nd' : t <= WHOLE / 16 ? '16th' : 'eighth' } as GraceNote);
        else rep.add('abc-grace-limit', where);
      }
      i = end < 0 ? s.length : end + 1;
    } else if (ch === '(') {
      const t = /\((\d)(?::(\d*))?(?::(\d*))?/y;
      t.lastIndex = i;
      const m = t.exec(s);
      if (m) {
        const p = Number(m[1]);
        const compound = c.time.den === 8 && c.time.num % 3 === 0;
        const dflt = p === 2 ? 3 : p === 3 ? 2 : p === 4 ? 3 : p === 6 ? 2 : p === 8 ? 3 : compound ? 3 : 2;
        const q = m[2] ? Number(m[2]) : dflt;
        const r = m[3] ? Number(m[3]) : p;
        if (p >= 2 && q >= 1) {
          v.tup = { actual: p, normal: q };
          v.tupLeft = r;
        } else rep.add('abc-tuplet-unknown', where);
        i += m[0].length;
      } else {
        v.pendingSlurs++;
        i++;
      }
    } else if (ch === ')') {
      const start = v.slurStack.pop();
      if (start && v.lastId && start !== v.lastId) v.slurs.push([start, v.lastId]);
      else rep.add('abc-slur-unmatched', where);
      i++;
    } else if (ch === '|' || ch === ':' || ch === '[' || ch === 'Z' || ch === 'X') {
      let done = false;
      if (ch === '[') {
        const f = /\[([A-Za-z]):([^\]]*)\]/y;
        f.lastIndex = i;
        const m = f.exec(s);
        const e = /\[(\d)(?![\d/,'A-Ga-g])/y;
        e.lastIndex = i;
        const me = e.exec(s);
        if (m) {
          applyField(c, m[1], m[2], where);
          i += m[0].length;
          done = true;
        } else if (me) {
          const n = Number(me[1]);
          if (n === 1 || n === 2) v.pendingEnding = n;
          else rep.add('abc-ending-unsupported', where, me[1]);
          i += me[0].length;
          done = true;
        }
      }
      if (!done && (ch === 'Z' || ch === 'X')) {
        const { frac, end } = readLength(s, i + 1);
        i = end;
        let count = frac[1] === 1 ? frac[0] : 1;
        if (count > 5000) {
          rep.add('abc-multirest-limit', where);
          count = 5000;
        }
        if (v.cur.length > 0) closeMeasure(c, v, {});
        for (let k = 0; k < count; k++) {
          if (v.measures.length >= MAX_MEASURES) throw new AbcImportError('Too many measures');
          v.measures.push({ events: [], ticks: measureTicks(c.time), wholeRest: true, time: { ...c.time }, display: c.display, key: c.key, tempo: k === 0 ? v.pendingTempo : undefined, repeatStart: k === 0 && v.pendingRepeatStart, repeatEnd: false, endingStart: k === 0 ? v.pendingEnding : undefined });
          v.bar++;
        }
        v.pendingRepeatStart = false;
        v.pendingEnding = undefined;
        v.pendingTempo = undefined;
        done = true;
      }
      if (!done) {
        BAR_RE.lastIndex = i;
        const m = BAR_RE.exec(s);
        if (m) {
          const tok = m[1];
          i += tok.length;
          closeMeasure(c, v, { repeatEnd: tok.startsWith(':'), endBarline: tok.includes(']') && !tok.startsWith('[') ? 'final' : tok === '||' || tok === '[|' ? 'double' : undefined });
          if (tok.endsWith(':')) v.pendingRepeatStart = true;
          const e = /\s*\[?([1-9])(?![\d/,'A-Ga-g])/y;
          e.lastIndex = i;
          const me = e.exec(s);
          if (me) {
            const n = Number(me[1]);
            if (n === 1 || n === 2) v.pendingEnding = n;
            else rep.add('abc-ending-unsupported', where, me[1]);
            i += me[0].length;
          }
          done = true;
        } else if (ch === '[') {
          // a chord
          i++;
          const items: Array<{ step: PitchStep; octave: number; alter: number; tied: boolean }> = [];
          let inner: Frac | undefined;
          while (i < s.length && s[i] !== ']') {
            if (s[i] === ' ') { i++; continue; }
            const p = readPitch();
            if (!p) {
              rep.add('abc-char-ignored', where);
              i++;
              continue;
            }
            const l = readLength(s, i);
            i = l.end;
            if (!inner && l.end > 0) inner = l.frac;
            let tied = false;
            if (s[i] === '-') { tied = true; i++; }
            items.push({ ...p, tied });
          }
          i++;
          const l = readLength(s, i);
          i = l.end;
          let tied = false;
          if (s[i] === '-') { tied = true; i++; }
          const len: Frac = inner ? [l.frac[0] * inner[0], l.frac[1] * inner[1]] : l.frac;
          if (items.length === 0) rep.add('abc-empty-chord', where);
          else emit(items.map((q) => ({ ...q, tied: q.tied || tied })), len);
          done = true;
        }
      }
      if (!done) {
        rep.add('abc-char-ignored', where);
        i++;
      }
    } else if (ch === 'z' || ch === 'x') {
      const l = readLength(s, i + 1);
      i = l.end;
      emit(null, l.frac);
    } else if (ch === '&') {
      rep.add('abc-overlay', where);
      i++;
    } else if (ch === '-' || ch === '*' || ch === '<' || ch === '>') {
      i++;
    } else {
      const p = readPitch();
      if (p) {
        const l = readLength(s, i);
        i = l.end;
        let tied = false;
        if (s[i] === '-') { tied = true; i++; }
        emit([{ ...p, tied }], l.frac);
      } else {
        rep.add('abc-char-ignored', where);
        i++;
      }
    }
  }
}

function voiceParams(rest: string): { name?: string; shortName?: string; clef?: string } {
  const get = (names: string[]): string | undefined => {
    for (const n of names) {
      const m = new RegExp(`(?:^|\\s)${n}="([^"]*)"|(?:^|\\s)${n}=(\\S+)`).exec(rest);
      if (m) return m[1] ?? m[2];
    }
    return undefined;
  };
  return { name: get(['name', 'nm']), shortName: get(['snm', 'sname', 'subname']), clef: get(['clef']) };
}

/** Imports the first tune of an ABC text. */
export function importAbc(input: string): ImportResult {
  if (input.length > MAX_CHARS) throw new AbcImportError('The file is too large to be an ABC tune');
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const lines = text.split(/\r\n|\r|\n/);
  const rep = new Reporter();
  const c: Ctx = { rep, time: { num: 4, den: 4 }, key: 0, unit: [1, 8], voices: [], cur: newVoice('__default', '', '', clefFrom(undefined, rep)), lead: undefined };
  c.voices.push(c.cur);
  let li = 0;
  let title = '';
  let subtitle = '';
  let composer = '';
  let unitSet = false;
  let headerTempo: MeasureDef['tempo'] | undefined;
  let sawKey = false;

  const switchVoice = (value: string, where: string): void => {
    const id = value.trim().split(/\s+/)[0] ?? '';
    if (id === '') return;
    const params = voiceParams(value);
    let v = c.voices.find((x) => x.id === id);
    if (!v) {
      if (c.voices.length >= MAX_VOICES + 1) throw new AbcImportError('Too many voices');
      const def = c.voices[0];
      if (def.id === '__default' && def.measures.length === 0 && def.cur.length === 0) c.voices.shift();
      v = newVoice(id, params.name ?? `Voice ${id}`, params.shortName ?? '', clefFrom(params.clef, rep));
      c.voices.push(v);
    } else {
      if (params.clef) v.clef = clefFrom(params.clef, rep);
      if (params.name) v.name = params.name;
      if (params.shortName) v.shortName = params.shortName;
    }
    c.cur = v;
    void where;
  };

  // header: up to and including K:
  for (; li < lines.length; li++) {
    const raw = lines[li];
    if (raw.trim() === '' || raw.startsWith('%')) continue;
    const m = /^([A-Za-z]):\s*(.*)$/.exec(raw);
    if (!m) throw new AbcImportError('Not an ABC file: a header field such as T: or K: was expected');
    const [, letter, valueRaw] = m;
    const value = valueRaw.replace(/\s%.*$/, '');
    if (letter === 'T') {
      if (title === '') title = value.trim();
      else if (subtitle === '') subtitle = value.trim();
    } else if (letter === 'C') composer = composer ? composer : value.trim();
    else if (letter === 'V') switchVoice(value, 'header');
    else if (letter === 'Q') {
      const t = parseTempo(value);
      if (t) headerTempo = t;
      else rep.add('abc-tempo-unknown', 'header', value.trim());
    } else if (letter === 'L') {
      applyField(c, 'L', value, 'header');
      unitSet = true;
    } else if (letter === 'K') {
      if (!unitSet) c.unit = c.time.num / c.time.den < 0.75 ? [1, 16] : [1, 8];
      applyField(c, 'K', value, 'header');
      sawKey = true;
      li++;
      break;
    } else if (letter === 'X') {
      // tune number
    } else applyField(c, letter, value, 'header');
  }
  if (!sawKey) throw new AbcImportError('The tune has no K: line');
  // a header V: line may carry the clef of the key line for the voice that was current
  for (const v of c.voices) if (v.id === '__default') v.clef = c.cur.clef;

  // body: until the first blank line
  let started = false;
  for (; li < lines.length; li++) {
    const raw = lines[li];
    const where = String(li + 1);
    if (raw.trim() === '') {
      if (started) {
        li++;
        break;
      }
      continue;
    }
    started = true;
    if (raw.startsWith('%%milasi:')) continue;
    if (raw.startsWith('%%')) {
      rep.add('abc-directive', where, raw.slice(2).trim().split(/\s+/)[0]);
      continue;
    }
    if (raw.startsWith('%')) continue;
    const f = /^([A-Za-z]):(?![|:])\s*(.*)$/.exec(raw);
    if (f) {
      const value = f[2].replace(/\s%.*$/, '');
      if (f[1] === 'w') lyricsLine(c, c.cur, value);
      else if (f[1] === 'V') switchVoice(value, where);
      else if (f[1] === 'T') rep.add('abc-field-ignored', where, 'T');
      else applyField(c, f[1], value, where);
      continue;
    }
    c.cur.lineNotes = [];
    c.cur.verse = 0;
    parseMusicLine(c, c.cur, raw, where);
  }
  for (; li < lines.length; li++) {
    if (/^X:/.test(lines[li])) {
      rep.add('abc-multiple-tunes');
      break;
    }
  }
  for (const v of c.voices) {
    if (v.cur.length > 0) closeMeasure(c, v, {});
    if (v.slurStack.length > 0) rep.add('abc-slur-unmatched');
    if (v.openHair) rep.add('abc-hairpin-unmatched');
  }
  const voices = c.voices.filter((v) => v.id !== '__default' || v.measures.length > 0 || c.voices.length === 1);
  const lead = voices.find((v) => v.measures.length > 0) ?? voices[0];
  const count = Math.max(0, ...voices.map((v) => v.measures.length));
  if (count === 0) throw new AbcImportError('The tune has no notes');
  if (voices.some((v) => v.measures.length !== count)) rep.add('abc-measure-count-differs');
  if (lead.measures[0] && headerTempo && !lead.measures[0].tempo) lead.measures[0].tempo = headerTempo;

  // measure definitions from the lead voice, lengths from the longest content of any voice
  const measures: MeasureDef[] = [];
  const lengths: number[] = [];
  let lastTime = { ...c.time };
  let lastKey = c.key;
  let lastDisplay: TimeSigDisplay | undefined;
  for (let i = 0; i < count; i++) {
    const rm = lead.measures[i];
    if (rm) {
      lastTime = rm.time;
      lastKey = rm.key;
      lastDisplay = rm.display;
    }
    const nominal = measureTicks(lastTime);
    const content = Math.max(0, ...voices.map((v) => v.measures[i]?.ticks ?? 0));
    const whole = voices.every((v) => !v.measures[i] || v.measures[i].wholeRest);
    let actual: number | undefined;
    if (content > nominal) {
      rep.add('abc-measure-overfull', String(i + 1));
      actual = content;
    } else if (!whole && content < nominal && i === 0) actual = content;
    else if (!whole && content < nominal) rep.add('abc-measure-short', String(i + 1));
    lengths.push(actual ?? nominal);
    const m = {
      id: newId(), timeSig: { ...lastTime }, ...(lastDisplay ? { timeSigDisplay: lastDisplay } : {}), keySig: lastKey,
      ...(rm?.tempo ? { tempo: rm.tempo } : {}), ...(actual !== undefined ? { actualTicks: actual } : {}),
      ...(rm?.endBarline ? { endBarline: rm.endBarline } : {}), ...(rm?.repeatStart ? { repeatStart: true } : {}), ...(rm?.repeatEnd ? { repeatEnd: true } : {}),
    } as MeasureDef;
    measures.push(m);
  }
  // endings: from an ending start to the bar that ends the section
  let volta: number | undefined;
  lead.measures.forEach((rm, i) => {
    if (rm.endingStart !== undefined) volta = rm.endingStart;
    if (volta !== undefined && i < measures.length) measures[i].volta = { number: volta as 1 | 2 };
    if (rm.repeatEnd || rm.endBarline) volta = undefined;
  });

  const parts: Part[] = [];
  const used: number[] = [];
  voices.forEach((v, vi) => {
    const slurs: Slur[] = v.slurs.map(([a, b]) => ({ id: newId(), startEventId: a, endEventId: b }) as Slur);
    const changes = v.clefChanges.filter((x) => x.bar < count && x.tick < lengths[x.bar]).map((x) => ({ measureId: measures[x.bar].id, tick: x.tick, clef: x.clef }));
    const staff = { id: newId(), clef: v.clef, measures: {}, slurs, ...(v.hairpins.length > 0 ? { hairpins: v.hairpins } : {}), ...(changes.length > 0 ? { clefChanges: changes } : {}) } as unknown as Staff;
    for (let i = 0; i < count; i++) {
      const rm = v.measures[i];
      const len = lengths[i];
      let events: ScoreEvent[];
      if (!rm || rm.events.length === 0) events = restEvent(len, len === measureTicks(measures[i].timeSig));
      else {
        events = [...rm.events];
        if (rm.ticks < len) events.push(...restEvent(len - rm.ticks, false));
      }
      staff.measures[measures[i].id] = { voices: [{ id: newId(), voiceIndex: 1, events } as Voice] };
    }
    const channel = nextFreeChannel(used);
    used.push(channel);
    const name = v.name || (voices.length > 1 ? `Voice ${vi + 1}` : 'Part 1');
    parts.push({ id: newId(), name, staves: [staff], instrument: 'default', midiChannel: channel, shortName: v.shortName || resolveShortName(name) } as Part);
  });

  const score = {
    schemaVersion: 7, id: newId(),
    meta: { title: title || 'Untitled Score', composer, ...(subtitle ? { subtitle } : {}) },
    parts, measures, groups: [], overrides: {},
  } as unknown as Score;
  applyKomaData(lines, score, rep);
  for (const p of validateScore(score) as Array<{ severity?: string; code?: string }>) {
    if (p.severity === 'error') rep.add('invalid-result', undefined, p.code);
  }
  return { score, issues: rep.list() };
}
