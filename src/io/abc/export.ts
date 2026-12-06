// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * ABC export (M9-8): one tune as UTF-8 text. See docs/design/m9-musicxml.md section 13.
 * One `V:` per staff and per extra voice; not written: overrides, mixer, note-name layer, caesura.
 */
import type { Clef, GraceNote, MeasureDef, NoteEvent, Pitch, Score, ScoreEvent, Staff } from '../../core/model';
import { formatChordSymbol } from '../../core/chordSymbol';
import { getPitchMidi } from '../../core/pitch';
import { durationTicks, measureTicks } from '../../core/time';
import { komaHeaderLines } from './komaData';

const SHARPS = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
const FLATS = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];
const alterFor = (step: string, fifths: number): number => (fifths > 0 && SHARPS.indexOf(step) < fifths ? 1 : fifths < 0 && FLATS.indexOf(step) < -fifths ? -1 : 0);
const KEY_NAMES = ['Cb', 'Gb', 'Db', 'Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#'];
const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b));
const oneLine = (s: string): string => s.replace(/[\r\n]+/g, ' ').trim();

interface Stream {
  id: string;
  name: string;
  shortName: string;
  staff: Staff;
  voiceIndex: number;
}

function clefName(clef: Clef): string {
  const base = clef.sign === 'F' ? 'bass' : clef.sign === 'C' ? (clef.line === 4 ? 'tenor' : 'alto') : 'treble';
  const shift = (clef as { octaveShift?: number }).octaveShift;
  return shift === -1 ? `${base}-8` : shift === 1 ? `${base}+8` : base;
}

function streamsOf(score: Score): Stream[] {
  const out: Stream[] = [];
  score.parts.forEach((part, pi) => {
    part.staves.forEach((staff, si) => {
      const indexes = new Set<number>([1]);
      for (const m of score.measures) for (const v of staff.measures[m.id]?.voices ?? []) indexes.add(v.voiceIndex);
      [...indexes].sort((a, b) => a - b).forEach((vi) => {
        const id = `P${pi + 1}${si > 0 ? String.fromCharCode(97 + si) : ''}${vi > 1 ? `v${vi}` : ''}`;
        const suffix = (si > 0 ? ` (${si + 1})` : '') + (vi > 1 ? ` (voice ${vi})` : '');
        out.push({ id, name: part.name + suffix, shortName: part.shortName, staff, voiceIndex: vi });
      });
    });
  });
  return out;
}

const written = (e: ScoreEvent): number => durationTicks(e.baseType, e.dots);

function chooseUnit(score: Score, streams: Stream[]): number {
  const all: number[] = [];
  for (const s of streams) {
    for (const m of score.measures) {
      for (const v of s.staff.measures[m.id]?.voices ?? []) {
        if (v.voiceIndex !== s.voiceIndex) continue;
        for (const e of v.events) all.push(written(e));
      }
    }
  }
  for (const unit of [480, 240, 120, 60, 30]) if (all.every((t) => t % unit === 0)) return unit;
  return 15;
}

function lenStr(ticks: number, unit: number): string {
  const g = gcd(ticks, unit) || 1;
  const num = ticks / g;
  const den = unit / g;
  if (den === 1) return num === 1 ? '' : String(num);
  if (num === 1) return den === 2 ? '/' : `/${den}`;
  return `${num}/${den}`;
}

function meterOf(m: MeasureDef): string {
  if (m.timeSigDisplay === 'common' && m.timeSig.num === 4 && m.timeSig.den === 4) return 'C';
  if (m.timeSigDisplay === 'cut' && m.timeSig.num === 2 && m.timeSig.den === 2) return 'C|';
  return `${m.timeSig.num}/${m.timeSig.den}`;
}

function tempoOf(t: NonNullable<MeasureDef['tempo']>): string {
  const sixteenths = Math.round(t.beatUnit * 4);
  const g = gcd(sixteenths, 16) || 1;
  const text = t.tempoText ? `"${t.tempoText.replace(/"/g, "'")}" ` : '';
  return `${text}${sixteenths / g}/${16 / g}=${t.bpm}`;
}

function pitchStr(p: Pitch, key: number, mem: Map<string, number>): string {
  const alter = Math.max(-2, Math.min(2, Math.round(p.alter)));
  const k = `${p.step}${p.octave}`;
  const eff = mem.get(k) ?? alterFor(p.step, key);
  let acc = '';
  if (alter !== eff) {
    acc = alter === 0 ? '=' : alter === 1 ? '^' : alter === 2 ? '^^' : alter === -1 ? '_' : '__';
    mem.set(k, alter);
  }
  let letter = p.step as string;
  let marks = '';
  if (p.octave >= 5) {
    letter = letter.toLowerCase();
    marks = "'".repeat(p.octave - 5);
  } else marks = ','.repeat(4 - p.octave);
  return acc + letter + marks;
}

const GRACE_TICKS: Record<GraceNote['baseType'], number> = { eighth: 480, '16th': 240, '32nd': 120 };

/** `"^text"` (above) and `"_text"` (below) annotations of the text marks (M10); ABC has no style, so only the text and the side travel. */
function annotations(texts: ReadonlyArray<{ text: string; placement: 'above' | 'below' }>): string {
  return texts.map((t) => `"${t.placement === 'below' ? '_' : '^'}${t.text.replace(/"/g, "'")}"`).join('');
}

/** A chord symbol as `"Am7"` in ASCII (ABC has no sharp and flat signs); the quotes cannot be inside, and a leading ^ _ < > @ would read back as a text mark. */
function chordAnnotation(e: ScoreEvent): string {
  if (!e.chordSymbol) return '';
  const text = formatChordSymbol(e.chordSymbol).replace(/♯/g, '#').replace(/♭/g, 'b').replace(/"/g, "'").replace(/^[\^_<>@]+/, '');
  return text === '' ? '' : `"${text}"`;
}

/** `!1!` to `!5!` (and `!0!`) of a note, or of the top tone of a chord: ABC writes one finger per note. */
function fingerDecoration(e: NoteEvent): string {
  let top: Pitch | undefined;
  for (const p of e.pitches) if (!top || getPitchMidi(p) > getPitchMidi(top)) top = p;
  return top?.fingering === undefined ? '' : `!${top.fingering}!`;
}

function decorations(e: ScoreEvent, hairStart: string[], hairEnd: string[]): string {
  let s = '';
  for (const h of hairEnd) s += `!${h})!`;
  for (const h of hairStart) s += `!${h}(!`;
  if (e.kind === 'note') {
    if (e.dynamic) s += `!${e.dynamic}!`;
    if (e.bowing) s += e.bowing === 'down' ? '!downbow!' : '!upbow!';
    if (e.ornament) s += e.ornament === 'trill' ? '!trill!' : e.ornament === 'mordent' ? '!mordent!' : e.ornament === 'invertedMordent' ? '!uppermordent!' : '!turn!';
  }
  if (e.fermata) s += e.fermata === 'below' ? '!invertedfermata!' : '!fermata!';
  if (e.phraseMark === 'breath') s += '!breath!';
  if (e.kind === 'note') {
    for (const a of e.articulations) s += a === 'staccato' ? '.' : a === 'tenuto' ? '!tenuto!' : a === 'accent' ? '!accent!' : a === 'marcato' ? '!marcato!' : '';
  }
  return s;
}

/** Tuplet group starts: index of the first event of a group to the `(p:q:r` text. */
function tupletMarkers(events: ScoreEvent[]): Map<number, string> {
  const marks = new Map<number, string>();
  let i = 0;
  while (i < events.length) {
    const t = events[i].tuplet;
    if (!t) {
      i++;
      continue;
    }
    let j = i;
    while (j < events.length && events[j].tuplet?.actual === t.actual && events[j].tuplet?.normal === t.normal) j++;
    const minWritten = Math.min(...events.slice(i, j).map(written));
    let k = i;
    while (k < j) {
      let sum = 0;
      let n = 0;
      while (k + n < j && sum < t.actual * minWritten) {
        sum += written(events[k + n]);
        n++;
      }
      marks.set(k, `(${t.actual}:${t.normal}:${Math.max(1, n)}`);
      k += Math.max(1, n);
    }
    i = j;
  }
  return marks;
}

interface VoiceCtx {
  unit: number;
  slurStarts: Map<string, number>;
  slurEnds: Map<string, number>;
  hairStarts: Map<string, string[]>;
  hairEnds: Map<string, string[]>;
}

function writeMeasure(events: ScoreEvent[] | undefined, m: MeasureDef, length: number, key: number, vc: VoiceCtx, clefsAt: Array<{ tick: number; clef: Clef }>, writeRehearsal: boolean): string {
  // The rehearsal mark (ABC has no boxed mark) is an annotation above the first event of the measure (M10).
  const rehearsal = writeRehearsal && m.rehearsal ? annotations([{ text: m.rehearsal, placement: 'above' }]) : '';
  // A measure rest with marks is written as a rest, not as Z, so the marks have a note to stand on.
  if (!events || events.length === 0) return rehearsal ? `${rehearsal}z${lenStr(length, vc.unit)}` : 'Z';
  if (events.length === 1 && events[0].kind === 'rest' && events[0].wholeMeasure && length === measureTicks(m.timeSig) && !rehearsal && !events[0].texts?.length && !events[0].chordSymbol) return 'Z';
  const mem = new Map<string, number>();
  const markers = tupletMarkers(events);
  const beat = m.timeSig.den === 8 && m.timeSig.num % 3 === 0 ? 1440 : 3840 / m.timeSig.den;
  const parts: string[] = [];
  let pos = 0;
  let prevLong = true;
  const pendingClefs = [...clefsAt].sort((a, b) => a.tick - b.tick);
  events.forEach((e, idx) => {
    let token = '';
    while (pendingClefs.length > 0 && pendingClefs[0].tick <= pos) token += `[K:clef=${clefName(pendingClefs.shift()!.clef)}]`;
    token += markers.get(idx) ?? '';
    token += '('.repeat(vc.slurStarts.get(e.id) ?? 0);
    if (idx === 0) token += rehearsal;
    token += chordAnnotation(e);
    token += annotations(e.texts ?? []);
    token += e.kind === 'note' ? fingerDecoration(e as NoteEvent) : '';
    token += decorations(e, vc.hairStarts.get(e.id) ?? [], vc.hairEnds.get(e.id) ?? []);
    const len = lenStr(written(e), vc.unit);
    if (e.kind === 'rest') token += `z${len}`;
    else {
      const ev = e as NoteEvent;
      let lastKind: GraceNote['kind'] | undefined;
      let open = false;
      for (const g of ev.graces ?? []) {
        if (g.kind !== lastKind) {
          if (open) token += '}';
          token += g.kind === 'acciaccatura' ? '{/' : '{';
          open = true;
          lastKind = g.kind;
        }
        token += pitchStr(g.pitch, key, mem) + lenStr(GRACE_TICKS[g.baseType], vc.unit);
      }
      if (open) token += '}';
      const anyTied = ev.pitches.some((p) => p.tiedToNext);
      const allTied = !anyTied && ev.tiedToNext === true;
      if (ev.pitches.length === 1) {
        token += pitchStr(ev.pitches[0], key, mem) + len;
        if (ev.pitches[0].tiedToNext || allTied) token += '-';
      } else {
        token += '[' + ev.pitches.map((p) => pitchStr(p, key, mem) + (p.tiedToNext || allTied ? '-' : '')).join('') + ']' + len;
      }
    }
    token += ')'.repeat(vc.slurEnds.get(e.id) ?? 0);
    const breakBefore = idx > 0 && (pos % beat === 0 || prevLong);
    parts.push((breakBefore ? ' ' : '') + token);
    prevLong = written(e) >= 960;
    pos += e.duration;
  });
  return parts.join('');
}

function lyricsLines(events: ScoreEvent[][]): string[] {
  const verses = new Set<number>();
  for (const m of events) for (const e of m) if (e.kind === 'note') for (const l of e.lyrics ?? []) verses.add(l.verse);
  const out: string[] = [];
  for (const verse of [...verses].sort((a, b) => a - b)) {
    const bars: string[] = [];
    for (const m of events) {
      const toks: string[] = [];
      for (const e of m) {
        if (e.kind !== 'note') continue;
        const l = e.lyrics?.find((x) => x.verse === verse);
        toks.push(l ? l.text.replace(/\s+/g, '~').replace(/[*|]/g, '') || '*' : '*');
      }
      bars.push(toks.join(' '));
    }
    out.push(`w: ${bars.filter((b) => b !== '').join(' | ')}`);
  }
  return out;
}

/** Writes the score as one ABC tune. */
export function exportAbc(score: Score): string {
  const streams = streamsOf(score);
  const unit = chooseUnit(score, streams);
  const first = score.measures[0];
  const lines: string[] = ['X:1', `T:${oneLine(score.meta.title)}`];
  if (score.meta.subtitle) lines.push(`T:${oneLine(score.meta.subtitle)}`);
  if (score.meta.composer) lines.push(`C:${oneLine(score.meta.composer)}`);
  if (score.meta.arranger) lines.push(`Z:${oneLine(score.meta.arranger)}`);
  lines.push(`M:${meterOf(first)}`, `L:${unit === 15 ? '1/256' : `1/${3840 / unit}`}`);
  if (first.tempo) lines.push(`Q:${tempoOf(first.tempo)}`);
  for (const s of streams) {
    const short = s.shortName ? ` snm="${s.shortName.replace(/"/g, "'")}"` : '';
    lines.push(`V:${s.id} clef=${clefName(s.staff.clef)} name="${oneLine(s.name).replace(/"/g, "'")}"${short}`);
  }
  lines.push(
    ...komaHeaderLines(
      score,
      streams.map((s) => ({ events: score.measures.flatMap((m) => s.staff.measures[m.id]?.voices.find((v) => v.voiceIndex === s.voiceIndex)?.events ?? []) }))
    )
  );
  lines.push(`K:${KEY_NAMES[Math.max(-7, Math.min(7, first.keySig)) + 7]}`);

  // blocks of up to four measures; a change of metre or key starts a new block
  const blocks: Array<[number, number]> = [];
  let start = 0;
  for (let i = 1; i <= score.measures.length; i++) {
    const prev = score.measures[i - 1];
    const cur = score.measures[i];
    const changed = cur !== undefined && (meterOf(cur) !== meterOf(prev) || cur.keySig !== prev.keySig);
    if (i === score.measures.length || i - start >= 4 || changed) {
      blocks.push([start, i]);
      start = i;
    }
  }

  const ctxFor = new Map<string, VoiceCtx>();
  streams.forEach((s) => {
    const ids = new Set<string>();
    for (const m of score.measures) for (const v of s.staff.measures[m.id]?.voices ?? []) if (v.voiceIndex === s.voiceIndex) for (const e of v.events) ids.add(e.id);
    const vc: VoiceCtx = { unit, slurStarts: new Map(), slurEnds: new Map(), hairStarts: new Map(), hairEnds: new Map() };
    for (const sl of s.staff.slurs ?? []) {
      if (!ids.has(sl.startEventId) || !ids.has(sl.endEventId)) continue;
      vc.slurStarts.set(sl.startEventId, (vc.slurStarts.get(sl.startEventId) ?? 0) + 1);
      vc.slurEnds.set(sl.endEventId, (vc.slurEnds.get(sl.endEventId) ?? 0) + 1);
    }
    for (const h of s.staff.hairpins ?? []) {
      if (!ids.has(h.startEventId) || !ids.has(h.endEventId)) continue;
      vc.hairStarts.set(h.startEventId, [...(vc.hairStarts.get(h.startEventId) ?? []), h.type]);
      vc.hairEnds.set(h.endEventId, [...(vc.hairEnds.get(h.endEventId) ?? []), h.type]);
    }
    ctxFor.set(s.id, vc);
  });

  const barAfter = (i: number): string => {
    const m = score.measures[i];
    const next = score.measures[i + 1];
    const end = m.repeatEnd === true;
    const begin = next?.repeatStart === true;
    if (end && begin) return '::';
    if (end) return m.endBarline === 'final' ? ':|]' : ':|';
    if (begin) return '|:';
    return m.endBarline === 'final' ? '|]' : m.endBarline === 'double' ? '||' : '|';
  };

  blocks.forEach(([from, to], bi) => {
    streams.forEach((s, si) => {
      const vc = ctxFor.get(s.id) as VoiceCtx;
      lines.push(`V:${s.id}`);
      const inline: string[] = [];
      const m0 = score.measures[from];
      if (from > 0) {
        const prev = score.measures[from - 1];
        if (meterOf(m0) !== meterOf(prev)) inline.push(`[M:${meterOf(m0)}]`);
        if (m0.keySig !== prev.keySig) inline.push(`[K:${KEY_NAMES[Math.max(-7, Math.min(7, m0.keySig)) + 7]}]`);
        if (si === 0 && m0.tempo) inline.push(`[Q:${tempoOf(m0.tempo)}]`);
      }
      let text = bi === 0 && m0.repeatStart ? '|: ' : '';
      text += inline.join('');
      const streamEvents: ScoreEvent[][] = [];
      for (let i = from; i < to; i++) {
        const m = score.measures[i];
        const evs = s.staff.measures[m.id]?.voices.find((v) => v.voiceIndex === s.voiceIndex)?.events;
        streamEvents.push(evs ?? []);
        const length = m.actualTicks ?? measureTicks(m.timeSig);
        const clefs = (s.staff.clefChanges ?? []).filter((c) => c.measureId === m.id).map((c) => ({ tick: c.tick, clef: c.clef }));
        let body = '';
        if (i > from) {
          const prev = score.measures[i - 1];
          if (si === 0 && m.tempo && m.tempo !== prev.tempo) body += `[Q:${tempoOf(m.tempo)}]`;
        }
        if (m.volta && score.measures[i - 1]?.volta?.number !== m.volta.number) body += `[${m.volta.number} `;
        body += writeMeasure(evs, m, length, m.keySig, vc, clefs, si === 0);
        text += (i > from ? ' ' : '') + body + ' ' + barAfter(i);
      }
      lines.push(text);
      lines.push(...lyricsLines(streamEvents));
    });
  });
  return lines.join('\n') + '\n';
}
