// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * MusicXML 4.0 export (M9-2), partwise. Pure: a Score in, an XML tree or text out.
 *
 * Mapping decisions (see docs/design/m9-musicxml.md):
 *  - `<divisions>` is 960, our ticks per quarter note, so every duration is written exactly.
 *  - A voice is written as `<voice>` = 4 * (staff index) + voiceIndex, with `<backup>` between voices and staves.
 *  - A pick-up measure is numbered 0 and marked `implicit="yes"`.
 *  - Pitches are written at sounding (concert) pitch.
 */
import type { ChordRoot, ChordSymbol, Clef, GraceNote, Hairpin, MeasureDef, NoteEvent, Part, Pedal, Pitch, RestEvent, Score, ScoreEvent, Slur, Staff, StaffGroup, TextMarkStyle, Transposition, Voice } from '../../core/model';
import { MAX_LYRIC_VERSES } from '../../core/model';
import { chordKindSuffix } from '../../core/chordSymbol';
import { isOneLineStaff } from '../../core/clef';
import { defaultPageSetup, paperSizeMm } from '../../core/pageSetup';
import { measureTicks, PPQ } from '../../core/time';
import { autoProgram } from '../../core/partSound';
import { isTransposing, writtenKeySig } from '../../core/transposition';
import { el, leaf, type XmlElement, writeXml } from '../xml/xml';
import { KIND_TO_MUSICXML } from './chordKinds';
import { figuredBassElement } from './figuredBassXml';
import { keyAltersElement } from './keyAltersXml';

export const MUSICXML_DOCTYPE =
  '<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">';

/** Beat unit (in quarter notes, as the model stores it) to MusicXML note type and dots. */
function beatUnitType(beatUnit: number): { type: string; dots: number } {
  if (beatUnit === 0.25) return { type: '16th', dots: 0 };
  if (beatUnit === 0.5) return { type: 'eighth', dots: 0 };
  if (beatUnit === 0.75) return { type: 'eighth', dots: 1 };
  if (beatUnit === 1.5) return { type: 'quarter', dots: 1 };
  if (beatUnit === 2) return { type: 'half', dots: 0 };
  if (beatUnit === 3) return { type: 'half', dots: 1 };
  if (beatUnit === 4) return { type: 'whole', dots: 0 };
  return { type: 'quarter', dots: 0 };
}

const pitchKey = (p: Pitch): string => `${p.step}${p.octave}${p.alter}`;

function accidentalName(alter: number): string | undefined {
  const names: Record<string, string> = {
    '0': 'natural',
    '1': 'sharp',
    '-1': 'flat',
    '2': 'double-sharp',
    '-2': 'flat-flat',
    '0.5': 'quarter-sharp',
    '-0.5': 'quarter-flat',
    '1.5': 'three-quarters-sharp',
    '-1.5': 'three-quarters-flat',
  };
  return names[String(alter)];
}

/** <transpose> from written to sounding pitch (the meaning of Part.transposition). */
function transposeElement(t: Transposition): XmlElement {
  return el('transpose', {}, leaf('diatonic', t.diatonic), leaf('chromatic', t.chromatic), ...(t.octaveChange ? [leaf('octave-change', t.octaveChange)] : []));
}

function clefElement(clef: Clef, staffNumber: number | undefined): XmlElement {
  return el(
    'clef',
    { number: staffNumber },
    leaf('sign', clef.sign === 'P' ? 'percussion' : clef.sign),
    leaf('line', clef.sign === 'P' ? 2 : clef.line),
    clef.octaveShift ? leaf('clef-octave-change', clef.octaveShift) : undefined
  );
}

function timeElement(m: MeasureDef): XmlElement {
  const symbol = m.timeSigDisplay === 'common' ? 'common' : m.timeSigDisplay === 'cut' ? 'cut' : undefined;
  return el('time', { symbol }, leaf('beats', m.timeSig.num), leaf('beat-type', m.timeSig.den));
}

function sameTime(a: MeasureDef, b: MeasureDef): boolean {
  return a.timeSig.num === b.timeSig.num && a.timeSig.den === b.timeSig.den && (a.timeSigDisplay ?? 'numeric') === (b.timeSigDisplay ?? 'numeric');
}

/** Groups of consecutive events of one voice that share a tuplet ratio: start and stop flags per event index. */
function tupletBrackets(events: ScoreEvent[]): Map<number, 'start' | 'stop'> {
  const marks = new Map<number, 'start' | 'stop'>();
  let i = 0;
  while (i < events.length) {
    const t = events[i].tuplet;
    if (!t) {
      i++;
      continue;
    }
    let j = i;
    while (j + 1 < events.length && events[j + 1].tuplet?.actual === t.actual && events[j + 1].tuplet?.normal === t.normal) j++;
    const run = events.slice(i, j + 1);
    const sameValue = run.every((e) => e.baseType === run[0].baseType && e.dots === run[0].dots);
    if (sameValue && t.actual > 0) {
      for (let k = i; k <= j; k += t.actual) {
        const end = Math.min(k + t.actual - 1, j);
        marks.set(k, 'start');
        marks.set(end, marks.get(end) === 'start' ? 'start' : 'stop');
      }
    } else {
      marks.set(i, 'start');
      marks.set(j, 'stop');
    }
    i = j + 1;
  }
  return marks;
}

/** A melisma line of a verse that is still running: the lyric element it started in and the last continuation. */
interface Melisma {
  lyric: XmlElement;
  start: XmlElement;
  lastContinue?: XmlElement;
}

interface LyricState {
  /** The previous syllable of this verse ended with a hyphen, so the next one continues the word. */
  prevHyphen: boolean;
  melisma?: Melisma;
}

interface PartState {
  /** Pitch keys tied to the next note, per staff index and voice index, carried across measures. */
  tied: Map<string, Set<string>>;
  /** Open slurs and wedges of the part with the number each one was given. */
  slurs: Map<string, number>;
  wedges: Map<string, number>;
  /** Open pedals of the part with the number each one was given (M14-5). */
  pedals: Map<string, number>;
  /** Lyric state per staff, voice and verse. */
  lyrics: Map<string, LyricState>;
}

function lowestFree(used: Iterable<number>): number {
  const taken = new Set(used);
  let n = 1;
  while (taken.has(n)) n++;
  return n;
}

const ARTICULATION_ELEMENTS: Record<string, string> = {
  staccato: 'staccato',
  tenuto: 'tenuto',
  accent: 'accent',
  marcato: 'strong-accent',
};

const ORNAMENT_ELEMENTS: Record<string, string> = {
  trill: 'trill-mark',
  mordent: 'mordent',
  invertedMordent: 'inverted-mordent',
  turn: 'turn',
};

/** Ornament, articulations (with breath mark and caesura) and fermata of an event, as `<notations>` children. */
function eventNotations(ev: ScoreEvent): XmlElement[] {
  const out: XmlElement[] = [];
  if (ev.kind === 'note' && ev.ornament && ORNAMENT_ELEMENTS[ev.ornament]) out.push(el('ornaments', {}, el(ORNAMENT_ELEMENTS[ev.ornament])));
  const artic: XmlElement[] = [];
  if (ev.kind === 'note') for (const a of ev.articulations) if (ARTICULATION_ELEMENTS[a]) artic.push(el(ARTICULATION_ELEMENTS[a]));
  if (ev.phraseMark === 'breath') artic.push(el('breath-mark'));
  if (ev.phraseMark === 'caesura') artic.push(el('caesura'));
  if (artic.length > 0) out.push(el('articulations', {}, ...artic));
  if (ev.fermata) out.push(el('fermata', { type: ev.fermata === 'above' ? 'upright' : 'inverted' }));
  if (ev.kind === 'note' && ev.bowing) out.push(el('technical', {}, el(ev.bowing === 'down' ? 'down-bow' : 'up-bow')));
  return out;
}

function chordRootElements(tag: 'root' | 'bass', r: ChordRoot, textAttr?: string): XmlElement {
  return el(tag, {}, leaf(`${tag}-step`, r.step, textAttr !== undefined ? { text: textAttr } : {}), r.alter !== 0 ? leaf(`${tag}-alter`, r.alter) : undefined);
}

/**
 * A chord symbol as a `<harmony>` before the note (M12-4). A symbol kept as text is written with an empty root text and
 * the whole text in the `text` of an "other" kind, which programs show as typed.
 */
function harmonyElement(symbol: ChordSymbol, staffNumber: number | undefined): XmlElement {
  if ('text' in symbol) {
    return el('harmony', {}, chordRootElements('root', { step: 'C', alter: 0 }, ''), leaf('kind', 'other', { text: symbol.text }), staffNumber ? leaf('staff', staffNumber) : undefined);
  }
  return el(
    'harmony',
    {},
    chordRootElements('root', symbol.root),
    leaf('kind', KIND_TO_MUSICXML[symbol.kind], { text: chordKindSuffix(symbol.kind) }),
    symbol.bass ? chordRootElements('bass', symbol.bass) : undefined,
    staffNumber ? leaf('staff', staffNumber) : undefined
  );
}

function directionElement(type: XmlElement, placement: string, voiceNumber: number, staffNumber: number | undefined): XmlElement {
  return el('direction', { placement }, el('direction-type', {}, type), leaf('voice', voiceNumber), staffNumber ? leaf('staff', staffNumber) : undefined);
}

/** `<words>` attributes of a text mark: expression is italic, technique bold italic, plain upright (M10). */
function wordsAttributes(style: TextMarkStyle): Record<string, string> {
  if (style === 'plain') return { 'font-style': 'normal' };
  return style === 'technique' ? { 'font-style': 'italic', 'font-weight': 'bold' } : { 'font-style': 'italic' };
}

/** The rehearsal mark of a measure as a boxed `<rehearsal>` direction above the staff. */
function rehearsalDirection(m: MeasureDef, staffNumber: number | undefined): XmlElement | undefined {
  if (!m.rehearsal) return undefined;
  return el(
    'direction',
    { placement: 'above' },
    el('direction-type', {}, leaf('rehearsal', m.rehearsal, { enclosure: 'rectangle' })),
    staffNumber ? leaf('staff', staffNumber) : undefined
  );
}

function graceElements(graces: GraceNote[], voiceNumber: number, staffNumber: number | undefined): XmlElement[] {
  return graces.map((g) =>
    el(
      'note',
      {},
      el('grace', { slash: g.kind === 'acciaccatura' ? 'yes' : undefined }),
      el('pitch', {}, leaf('step', g.pitch.step), g.pitch.alter !== 0 ? leaf('alter', g.pitch.alter) : undefined, leaf('octave', g.pitch.octave)),
      leaf('voice', voiceNumber),
      leaf('type', g.baseType),
      staffNumber ? leaf('staff', staffNumber) : undefined
    )
  );
}

function closeMelisma(st: LyricState): void {
  const m = st.melisma;
  if (!m) return;
  if (m.lastContinue) m.lastContinue.attrs.type = 'stop';
  else m.lyric.children = m.lyric.children.filter((c) => c !== m.start);
  st.melisma = undefined;
}

/** The `<lyric>` elements of one note, one per verse that has a syllable or a running melisma. */
function lyricElements(ev: NoteEvent, keyPrefix: string, lyrics: Map<string, LyricState>): XmlElement[] {
  const out: XmlElement[] = [];
  for (let verse = 1; verse <= MAX_LYRIC_VERSES; verse++) {
    const key = `${keyPrefix}:${verse}`;
    const st = lyrics.get(key) ?? { prevHyphen: false };
    const syl = ev.lyrics?.find((l) => l.verse === verse && l.text.replace(/[-_]+$/, '').length > 0);
    if (syl) {
      closeMelisma(st);
      const clean = syl.text.replace(/[-_]+$/, '');
      const hyphen = syl.text.endsWith('-');
      const extender = syl.text.endsWith('_');
      const syllabic = st.prevHyphen ? (hyphen ? 'middle' : 'end') : hyphen ? 'begin' : 'single';
      const start = extender ? el('extend', { type: 'start' }) : undefined;
      const lyric = el('lyric', { number: verse }, leaf('syllabic', syllabic), leaf('text', clean), start);
      if (start) st.melisma = { lyric, start };
      st.prevHyphen = hyphen;
      out.push(lyric);
    } else if (st.melisma) {
      const cont = el('extend', { type: 'continue' });
      out.push(el('lyric', { number: verse }, cont));
      st.melisma.lastContinue = cont;
    }
    lyrics.set(key, st);
  }
  return out;
}

/** A rest ends every running melisma of its voice. */
function breakMelismas(keyPrefix: string, lyrics: Map<string, LyricState>): void {
  for (let verse = 1; verse <= MAX_LYRIC_VERSES; verse++) {
    const st = lyrics.get(`${keyPrefix}:${verse}`);
    if (st) closeMelisma(st);
  }
}

function noteElements(
  ev: NoteEvent,
  voiceNumber: number,
  staffNumber: number | undefined,
  tuplet: 'start' | 'stop' | undefined,
  incomingTies: Set<string>,
  firstNotations: XmlElement[],
  lyricEls: XmlElement[],
  /** The instrument id of a single-sound percussion part (M15-9): its notes are written as unpitched notes. */
  drumInstrumentId?: string
): { elements: XmlElement[]; outgoing: Set<string> } {
  const out: XmlElement[] = [];
  const outgoing = new Set<string>();
  ev.pitches.forEach((p, k) => {
    const key = pitchKey(p);
    const tieStop = incomingTies.has(key);
    const tieStart = Boolean(ev.tiedToNext || p.tiedToNext);
    if (tieStart) outgoing.add(key);
    const accidental = ev.showAccidental ? accidentalName(p.alter) : undefined;
    const notations: XmlElement[] = [];
    if (tieStop) notations.push(el('tied', { type: 'stop' }));
    if (tieStart) notations.push(el('tied', { type: 'start' }));
    if (k === 0) notations.push(...firstNotations.filter((n) => n.name === 'slur'));
    if (k === 0 && tuplet) notations.push(el('tuplet', { type: tuplet, number: 1, bracket: 'yes' }));
    if (k === 0) notations.push(...firstNotations.filter((n) => n.name !== 'slur'));
    // The finger of this tone (M12-4) joins the `<technical>` of the note, next to a bow sign.
    if (p.fingering !== undefined) {
      const technical = notations.find((n) => n.name === 'technical');
      if (technical) technical.children.push(leaf('fingering', p.fingering));
      else notations.push(el('technical', {}, leaf('fingering', p.fingering)));
    }
    out.push(
      el(
        'note',
        {},
        k > 0 ? el('chord') : undefined,
        drumInstrumentId !== undefined
          ? el('unpitched', {}, leaf('display-step', p.step), leaf('display-octave', p.octave))
          : el('pitch', {}, leaf('step', p.step), p.alter !== 0 ? leaf('alter', p.alter) : undefined, leaf('octave', p.octave)),
        leaf('duration', ev.duration),
        tieStop ? el('tie', { type: 'stop' }) : undefined,
        tieStart ? el('tie', { type: 'start' }) : undefined,
        drumInstrumentId !== undefined ? el('instrument', { id: drumInstrumentId }) : undefined,
        leaf('voice', voiceNumber),
        leaf('type', ev.baseType),
        ...Array.from({ length: ev.dots }, () => el('dot')),
        accidental ? leaf('accidental', accidental) : undefined,
        ev.tuplet
          ? el('time-modification', {}, leaf('actual-notes', ev.tuplet.actual), leaf('normal-notes', ev.tuplet.normal), leaf('normal-type', ev.baseType))
          : undefined,
        staffNumber ? leaf('staff', staffNumber) : undefined,
        notations.length > 0 ? el('notations', {}, ...notations) : undefined,
        ...(k === 0 ? lyricEls : [])
      )
    );
  });
  return { elements: out, outgoing };
}

function restElement(
  ev: RestEvent,
  voiceNumber: number,
  staffNumber: number | undefined,
  tuplet: 'start' | 'stop' | undefined,
  firstNotations: XmlElement[]
): XmlElement {
  const notations = [...(tuplet ? [el('tuplet', { type: tuplet, number: 1, bracket: 'yes' })] : []), ...firstNotations];
  return el(
    'note',
    {},
    el('rest', { measure: ev.wholeMeasure ? 'yes' : undefined }),
    leaf('duration', ev.duration),
    leaf('voice', voiceNumber),
    ev.wholeMeasure ? undefined : leaf('type', ev.baseType),
    ...(ev.wholeMeasure ? [] : Array.from({ length: ev.dots }, () => el('dot'))),
    ev.tuplet
      ? el('time-modification', {}, leaf('actual-notes', ev.tuplet.actual), leaf('normal-notes', ev.tuplet.normal), leaf('normal-type', ev.baseType))
      : undefined,
    staffNumber ? leaf('staff', staffNumber) : undefined,
    notations.length > 0 ? el('notations', {}, ...notations) : undefined
  );
}

function tempoDirection(m: MeasureDef, staffNumber: number | undefined): XmlElement | undefined {
  if (!m.tempo) return undefined;
  const t = m.tempo;
  const unit = beatUnitType(t.beatUnit);
  const types: XmlElement[] = [];
  if (t.tempoText) types.push(el('direction-type', {}, leaf('words', t.tempoText)));
  if (!t.hideMetronome) {
    types.push(
      el(
        'direction-type',
        {},
        el('metronome', {}, leaf('beat-unit', unit.type), ...Array.from({ length: unit.dots }, () => el('beat-unit-dot')), leaf('per-minute', t.bpm))
      )
    );
  }
  return el(
    'direction',
    { placement: 'above' },
    ...types,
    staffNumber ? leaf('staff', staffNumber) : undefined,
    el('sound', { tempo: Number((t.bpm * t.beatUnit).toFixed(4)) })
  );
}

function barlineElements(score: Score, index: number): XmlElement[] {
  const m = score.measures[index];
  const prev = score.measures[index - 1];
  const next = score.measures[index + 1];
  const out: XmlElement[] = [];
  const voltaStarts = m.volta && prev?.volta?.number !== m.volta.number;
  const voltaEnds = m.volta && next?.volta?.number !== m.volta.number;
  if (m.repeatStart || voltaStarts) {
    out.push(
      el(
        'barline',
        { location: 'left' },
        m.repeatStart ? leaf('bar-style', 'heavy-light') : undefined,
        voltaStarts && m.volta ? el('ending', { number: m.volta.number, type: 'start' }, `${m.volta.number}.`) : undefined,
        m.repeatStart ? el('repeat', { direction: 'forward' }) : undefined
      )
    );
  }
  const style = m.repeatEnd ? 'light-heavy' : m.endBarline === 'double' ? 'light-light' : m.endBarline === 'final' ? 'light-heavy' : undefined;
  if (style || voltaEnds) {
    out.push(
      el(
        'barline',
        { location: 'right' },
        style ? leaf('bar-style', style) : undefined,
        voltaEnds && m.volta ? el('ending', { number: m.volta.number, type: m.repeatEnd ? 'stop' : 'discontinue' }) : undefined,
        m.repeatEnd ? el('repeat', { direction: 'backward' }) : undefined
      )
    );
  }
  return out;
}

/** Slurs and hairpins of a staff indexed by the event they start and end on. */
function spanIndex(slurs: Slur[], hairpins: Hairpin[], pedals: Pedal[]) {
  const group = <T extends { startEventId: string; endEventId: string }>(items: T[], key: 'startEventId' | 'endEventId'): Map<string, T[]> => {
    const map = new Map<string, T[]>();
    for (const it of items) map.set(it[key], [...(map.get(it[key]) ?? []), it]);
    return map;
  };
  return {
    slurStart: group(slurs, 'startEventId'),
    slurEnd: group(slurs, 'endEventId'),
    hairpinStart: group(hairpins, 'startEventId'),
    hairpinEnd: group(hairpins, 'endEventId'),
    pedalStart: group(pedals, 'startEventId'),
    pedalEnd: group(pedals, 'endEventId'),
  };
}

/**
 * What the pedals of a staff do at one event: a pedal that ends where another starts is a change (the first comes up as
 * the second goes down); one that starts and ends on the same event is written as a start and a stop.
 */
function pedalActions(starts: Pedal[], ends: Pedal[], eventId: string): { changes: Array<{ from: Pedal; to: Pedal }>; begins: Pedal[]; stops: Pedal[] } {
  const ending = ends.filter((p) => p.startEventId !== eventId);
  const beginning = starts.filter((p) => p.endEventId !== eventId);
  const n = Math.min(ending.length, beginning.length);
  return {
    changes: ending.slice(0, n).map((from, i) => ({ from, to: beginning[i] })),
    begins: [...beginning.slice(n), ...starts.filter((p) => p.endEventId === eventId)],
    stops: [...ending.slice(n), ...ends.filter((p) => p.startEventId === eventId)],
  };
}

/** `<pedal>` direction; a text pedal shows "Ped." and a line pedal also a line (the `line` attribute is what is read back). */
function pedalElement(type: 'start' | 'stop' | 'change', number: number, style: Pedal['style'] | undefined): XmlElement {
  return type === 'stop' ? el('pedal', { type, number }) : el('pedal', { type, number, line: style === 'line' ? 'yes' : 'no', sign: 'yes' });
}

function partElement(score: Score, part: Part, partIndex: number): XmlElement {
  const staffCount = part.staves.length;
  const state: PartState = { tied: new Map(), slurs: new Map(), wedges: new Map(), pedals: new Map(), lyrics: new Map() };
  const staffMarks = part.staves.map((st) => spanIndex(st.slurs ?? [], st.hairpins ?? [], st.pedals ?? []));
  const measures: XmlElement[] = [];
  const first = score.measures[0];
  const hasPickupFirst = first !== undefined && first.actualTicks !== undefined && first.actualTicks < measureTicks(first.timeSig);

  score.measures.forEach((m, mi) => {
    const prev = score.measures[mi - 1];
    const isPickup = m.actualTicks !== undefined && m.actualTicks < measureTicks(m.timeSig);
    const number = hasPickupFirst ? mi : mi + 1;
    const children: Array<XmlElement | undefined> = [];

    if (m.pageBreakBefore) children.push(el('print', { 'new-page': 'yes' }));
    else if (m.systemBreakBefore) children.push(el('print', { 'new-system': 'yes' }));
    const bars = barlineElements(score, mi);
    const leftBar = bars.find((b) => b.attrs.location === 'left');
    const rightBar = bars.find((b) => b.attrs.location === 'right');
    if (leftBar) children.push(leftBar);

    // attributes: divisions, key, time, staves, clefs at the very start; key and time again when they change
    const attrs: Array<XmlElement | undefined> = [];
    if (mi === 0) attrs.push(leaf('divisions', PPQ));
    // a transposing part is written in its own key (M9b-5): the concert key moved by the part's interval
    const writtenKey = writtenKeySig(part, m);
    const keyAlters = isTransposing(part.transposition) ? undefined : m.keyAlters;
    const prevAlters = prev && !isTransposing(part.transposition) ? prev.keyAlters : undefined;
    const keyChanged = JSON.stringify(keyAlters ?? null) !== JSON.stringify(prevAlters ?? null);
    if (mi === 0 || writtenKey !== (prev ? writtenKeySig(part, prev) : undefined) || keyChanged) {
      attrs.push(keyAlters ? keyAltersElement(keyAlters) : el('key', {}, leaf('fifths', writtenKey)));
    }
    if (mi === 0 || (prev && !sameTime(m, prev))) attrs.push(timeElement(m));
    if (mi === 0) {
      if (staffCount > 1) attrs.push(leaf('staves', staffCount));
      part.staves.forEach((st, si) => attrs.push(clefElement(st.clef, staffCount > 1 ? si + 1 : undefined)));
      // a one-line percussion staff (M24) says so, so a reader draws one line
      part.staves.forEach((st, si) => {
        if (isOneLineStaff(st)) attrs.push(el('staff-details', { number: staffCount > 1 ? si + 1 : undefined }, leaf('staff-lines', 1)));
      });
      if (isTransposing(part.transposition)) attrs.push(transposeElement(part.transposition));
    }
    const attributes = attrs.filter((a): a is XmlElement => a !== undefined);
    if (attributes.length > 0) children.push(el('attributes', {}, ...attributes));

    if (partIndex === 0) {
      children.push(rehearsalDirection(m, staffCount > 1 ? 1 : undefined));
      children.push(tempoDirection(m, staffCount > 1 ? 1 : undefined));
    }

    // voices: one block per (staff, voice); every block starts at the beginning of the measure
    let blockTotal = 0;
    let firstBlock = true;
    part.staves.forEach((st: Staff, si) => {
      const staffNumber = staffCount > 1 ? si + 1 : undefined;
      const sm = st.measures[m.id];
      const voices: Voice[] = [...(sm?.voices ?? [])].sort((a, b) => a.voiceIndex - b.voiceIndex);
      const changes = (st.clefChanges ?? []).filter((c) => c.measureId === m.id).sort((a, b) => a.tick - b.tick);
      let changeIdx = 0;
      const firstVoice = voices.findIndex((v) => v.events.length > 0);
      voices.forEach((voice, vi) => {
        if (voice.events.length === 0) return;
        if (!firstBlock) children.push(el('backup', {}, leaf('duration', blockTotal)));
        firstBlock = false;
        const voiceNumber = si * 4 + voice.voiceIndex;
        const tieKey = `${si}:${voice.voiceIndex}`;
        let incoming = state.tied.get(tieKey) ?? new Set<string>();
        const brackets = tupletBrackets(voice.events);
        let cursor = 0;
        voice.events.forEach((ev, ei) => {
          // a clef change of this staff is written inside its first voice, at its tick
          if (vi === firstVoice) {
            while (changeIdx < changes.length && changes[changeIdx].tick <= cursor) {
              children.push(el('attributes', {}, clefElement(changes[changeIdx].clef, staffNumber)));
              changeIdx++;
            }
          }
          const marks = staffMarks[si];
          const bracket = brackets.get(ei);
          const lyricKey = `${si}:${voice.voiceIndex}`;
          // slurs: stops first, so a number can be used again on the same event
          const spanNotations: XmlElement[] = [];
          for (const sl of marks.slurEnd.get(ev.id) ?? []) {
            const n = state.slurs.get(sl.id);
            if (n !== undefined) {
              spanNotations.push(el('slur', { type: 'stop', number: n }));
              state.slurs.delete(sl.id);
            }
          }
          for (const sl of marks.slurStart.get(ev.id) ?? []) {
            const n = lowestFree(state.slurs.values());
            state.slurs.set(sl.id, n);
            spanNotations.push(el('slur', { type: 'start', number: n, placement: sl.placement }));
          }
          const firstNotations = [...spanNotations, ...eventNotations(ev)];
          // directions that come before the note: dynamic and the start of a hairpin
          if (ev.kind === 'note' && ev.dynamic) {
            children.push(directionElement(el('dynamics', {}, el(ev.dynamic)), 'below', voiceNumber, staffNumber));
          }
          if (ev.chordSymbol) children.push(harmonyElement(ev.chordSymbol, staffNumber));
          for (const tm of ev.texts ?? []) {
            children.push(directionElement(leaf('words', tm.text, wordsAttributes(tm.style)), tm.placement, voiceNumber, staffNumber));
          }
          if (ev.figuredBass) children.push(figuredBassElement(ev.figuredBass, ev.duration));
          const pedal = pedalActions(marks.pedalStart.get(ev.id) ?? [], marks.pedalEnd.get(ev.id) ?? [], ev.id);
          for (const c of pedal.changes) {
            const n = state.pedals.get(c.from.id) ?? lowestFree(state.pedals.values());
            state.pedals.delete(c.from.id);
            state.pedals.set(c.to.id, n);
            children.push(directionElement(pedalElement('change', n, c.to.style), 'below', voiceNumber, staffNumber));
          }
          for (const p of pedal.begins) {
            const n = lowestFree(state.pedals.values());
            state.pedals.set(p.id, n);
            children.push(directionElement(pedalElement('start', n, p.style), 'below', voiceNumber, staffNumber));
          }
          for (const h of marks.hairpinStart.get(ev.id) ?? []) {
            const n = lowestFree(state.wedges.values());
            state.wedges.set(h.id, n);
            children.push(directionElement(el('wedge', { type: h.type, number: n }), 'below', voiceNumber, staffNumber));
          }
          if (ev.kind === 'note') {
            if (ev.graces && ev.graces.length > 0) children.push(...graceElements(ev.graces, voiceNumber, staffNumber));
            const r = noteElements(ev, voiceNumber, staffNumber, bracket, incoming, firstNotations, lyricElements(ev, `${partIndex}:${lyricKey}`, state.lyrics), part.drumKey !== undefined ? `P${partIndex + 1}-I1` : undefined);
            children.push(...r.elements);
            incoming = r.outgoing;
          } else {
            breakMelismas(`${partIndex}:${lyricKey}`, state.lyrics);
            children.push(restElement(ev, voiceNumber, staffNumber, bracket, firstNotations));
            incoming = new Set<string>();
          }
          for (const h of marks.hairpinEnd.get(ev.id) ?? []) {
            const n = state.wedges.get(h.id);
            if (n !== undefined) {
              children.push(directionElement(el('wedge', { type: 'stop', number: n }), 'below', voiceNumber, staffNumber));
              state.wedges.delete(h.id);
            }
          }
          for (const p of pedal.stops) {
            const n = state.pedals.get(p.id);
            if (n !== undefined) {
              children.push(directionElement(pedalElement('stop', n, p.style), 'below', voiceNumber, staffNumber));
              state.pedals.delete(p.id);
            }
          }
          cursor += ev.duration;
        });
        state.tied.set(tieKey, incoming);
        blockTotal = cursor;
        if (vi === firstVoice) {
          while (changeIdx < changes.length) {
            children.push(el('attributes', {}, clefElement(changes[changeIdx].clef, staffNumber)));
            changeIdx++;
          }
        }
      });
    });
    if (rightBar) children.push(rightBar);
    measures.push(el('measure', { number, implicit: isPickup ? 'yes' : undefined }, ...children));
  });

  for (const st of state.lyrics.values()) closeMelisma(st);
  return el('part', { id: `P${partIndex + 1}` }, ...measures);
}

function partListElements(score: Score): XmlElement[] {
  const out: XmlElement[] = [];
  const partIndexById = new Map(score.parts.map((p, i) => [p.id, i] as const));
  const groups: Array<{ group: StaffGroup; first: number; last: number; number: number }> = [];
  score.groups.forEach((g, gi) => {
    const idx = g.partIds.map((id) => partIndexById.get(id)).filter((i): i is number => i !== undefined);
    if (idx.length > 0) groups.push({ group: g, first: Math.min(...idx), last: Math.max(...idx), number: gi + 1 });
  });
  score.parts.forEach((part, pi) => {
    // outer groups open first (larger span first), inner groups close first
    for (const g of groups.filter((x) => x.first === pi).sort((a, b) => b.last - a.last)) {
      const symbol = g.group.bracket === 'brace' ? 'brace' : g.group.bracket === 'bracket' ? 'bracket' : 'none';
      const barline = g.group.barlineSpan === 'through' ? 'yes' : g.group.barlineSpan === 'mensurstrich' ? 'Mensurstrich' : 'no';
      out.push(
        el(
          'part-group',
          { type: 'start', number: g.number },
          g.group.name ? leaf('group-name', g.group.name) : undefined,
          leaf('group-symbol', symbol),
          leaf('group-barline', barline)
        )
      );
    }
    out.push(
      el(
        'score-part',
        { id: `P${pi + 1}` },
        leaf('part-name', part.name),
        leaf('part-abbreviation', part.shortName),
        el('score-instrument', { id: `P${pi + 1}-I1` }, leaf('instrument-name', part.name)),
        el(
          'midi-instrument',
          { id: `P${pi + 1}-I1` },
          leaf('midi-channel', (part.drumKey !== undefined ? 9 : part.midiChannel) + 1),
          // M13-3b: a sound the user chose; the automatic one needs no entry.
          part.sound !== undefined && part.sound !== autoProgram(part) ? leaf('midi-program', part.sound + 1) : undefined,
          // M15-9: the percussion key of a single-sound percussion part (1..128 in the file)
          part.drumKey !== undefined ? leaf('midi-unpitched', part.drumKey + 1) : undefined,
          // M13-3c: stereo position in degrees (-90 left, 90 right); the centre needs no entry.
          part.pan !== undefined && part.pan !== 0 ? leaf('pan', Math.round(part.pan * 90)) : undefined
        )
      )
    );
    for (const g of groups.filter((x) => x.last === pi).sort((a, b) => a.first - b.first)) {
      out.push(el('part-group', { type: 'stop', number: g.number }));
    }
  });
  return out;
}

const round2 = (x: number): number => Number(x.toFixed(2));

/** `<defaults>`: scaling (staff height) and the page layout in tenths (a tenth is a fortieth of the staff height). */
function defaultsElement(score: Score): XmlElement | undefined {
  const setup = score.pageSetup ?? defaultPageSetup();
  const size = paperSizeMm(setup);
  if (!size) return undefined;
  const tenths = (mm: number): number => round2((mm * 40) / setup.staffHeightMm);
  const m = setup.marginsMm;
  return el(
    'defaults',
    {},
    el('scaling', {}, leaf('millimeters', setup.staffHeightMm), leaf('tenths', 40)),
    el(
      'page-layout',
      {},
      leaf('page-height', tenths(size.heightMm)),
      leaf('page-width', tenths(size.widthMm)),
      el(
        'page-margins',
        { type: 'both' },
        leaf('left-margin', tenths(m.left)),
        leaf('right-margin', tenths(m.right)),
        leaf('top-margin', tenths(m.top)),
        leaf('bottom-margin', tenths(m.bottom))
      )
    )
  );
}

/**
 * Title, subtitle, composer and arranger as credits, so other programs draw the same title block. Every credit has a
 * position in tenths (from the bottom left of the page) and a justification; without them programs pile the texts
 * on top of each other.
 */
function creditElements(score: Score): XmlElement[] {
  const setup = score.pageSetup ?? defaultPageSetup();
  const size = paperSizeMm(setup);
  if (!size) return [];
  const tenths = (mm: number): number => round2((mm * 40) / setup.staffHeightMm);
  const width = tenths(size.widthMm);
  const top = tenths(size.heightMm) - tenths(setup.marginsMm.top);
  const right = width - tenths(setup.marginsMm.right);
  const credit = (
    type: string,
    text: string | undefined,
    x: number,
    y: number,
    justify: 'left' | 'center' | 'right',
    fontSize: number,
    bold = false
  ): XmlElement | undefined =>
    text
      ? el(
          'credit',
          { page: 1 },
          leaf('credit-type', type),
          leaf('credit-words', text, {
            'default-x': round2(x),
            'default-y': round2(y),
            justify,
            valign: 'top',
            'font-size': fontSize,
            'font-weight': bold ? 'bold' : undefined,
          })
        )
      : undefined;
  return [
    credit('title', score.meta.title, width / 2, top, 'center', 24, true),
    credit('subtitle', score.meta.subtitle, width / 2, top - 40, 'center', 14),
    credit('composer', score.meta.composer, right, top - 70, 'right', 12),
    credit('arranger', score.meta.arranger, right, top - 90, 'right', 12),
  ].filter((c): c is XmlElement => c !== undefined);
}

/** The MusicXML document of a score as an element tree. */
export function scoreToMusicXml(score: Score): XmlElement {
  const identification = el(
    'identification',
    {},
    score.meta.composer ? leaf('creator', score.meta.composer, { type: 'composer' }) : undefined,
    score.meta.arranger ? leaf('creator', score.meta.arranger, { type: 'arranger' }) : undefined,
    el('encoding', {}, leaf('software', 'MiLaSi')),
    score.meta.tuning || score.meta.signSet || score.meta.komaReminder
      ? el(
          'miscellaneous',
          {},
          score.meta.tuning ? leaf('miscellaneous-field', score.meta.tuning, { name: 'milasi-tuning' }) : undefined,
          score.meta.signSet ? leaf('miscellaneous-field', score.meta.signSet, { name: 'milasi-sign-set' }) : undefined,
          score.meta.komaReminder ? leaf('miscellaneous-field', 'true', { name: 'milasi-koma-reminder' }) : undefined
        )
      : undefined
  );
  return el(
    'score-partwise',
    { version: '4.0' },
    el('work', {}, leaf('work-title', score.meta.title)),
    identification,
    defaultsElement(score),
    ...creditElements(score),
    el('part-list', {}, ...partListElements(score)),
    ...score.parts.map((p, i) => partElement(score, p, i))
  );
}

/** The MusicXML text of a score (UTF-8, with the MusicXML 4.0 DOCTYPE). */
export function exportMusicXml(score: Score): string {
  return writeXml(scoreToMusicXml(score), { doctype: MUSICXML_DOCTYPE });
}
