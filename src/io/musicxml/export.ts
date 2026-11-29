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
import type { Clef, MeasureDef, NoteEvent, Part, Pitch, RestEvent, Score, ScoreEvent, Staff, StaffGroup, Voice } from '../../core/model';
import { measureTicks, PPQ } from '../../core/time';
import { el, leaf, type XmlElement, writeXml } from '../xml/xml';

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

function clefElement(clef: Clef, staffNumber: number | undefined): XmlElement {
  return el(
    'clef',
    { number: staffNumber },
    leaf('sign', clef.sign),
    leaf('line', clef.line),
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

interface PartState {
  /** Pitch keys tied to the next note, per staff index and voice index, carried across measures. */
  tied: Map<string, Set<string>>;
}

function noteElements(
  ev: NoteEvent,
  voiceNumber: number,
  staffNumber: number | undefined,
  tuplet: 'start' | 'stop' | undefined,
  incomingTies: Set<string>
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
    if (k === 0 && tuplet) notations.push(el('tuplet', { type: tuplet, number: 1, bracket: 'yes' }));
    out.push(
      el(
        'note',
        {},
        k > 0 ? el('chord') : undefined,
        el('pitch', {}, leaf('step', p.step), p.alter !== 0 ? leaf('alter', p.alter) : undefined, leaf('octave', p.octave)),
        leaf('duration', ev.duration),
        tieStop ? el('tie', { type: 'stop' }) : undefined,
        tieStart ? el('tie', { type: 'start' }) : undefined,
        leaf('voice', voiceNumber),
        leaf('type', ev.baseType),
        ...Array.from({ length: ev.dots }, () => el('dot')),
        accidental ? leaf('accidental', accidental) : undefined,
        ev.tuplet
          ? el('time-modification', {}, leaf('actual-notes', ev.tuplet.actual), leaf('normal-notes', ev.tuplet.normal), leaf('normal-type', ev.baseType))
          : undefined,
        staffNumber ? leaf('staff', staffNumber) : undefined,
        notations.length > 0 ? el('notations', {}, ...notations) : undefined
      )
    );
  });
  return { elements: out, outgoing };
}

function restElement(
  ev: RestEvent,
  voiceNumber: number,
  staffNumber: number | undefined,
  tuplet: 'start' | 'stop' | undefined
): XmlElement {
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
    tuplet ? el('notations', {}, el('tuplet', { type: tuplet, number: 1, bracket: 'yes' })) : undefined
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

function partElement(score: Score, part: Part, partIndex: number): XmlElement {
  const staffCount = part.staves.length;
  const state: PartState = { tied: new Map() };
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
    if (mi === 0 || m.keySig !== prev?.keySig) attrs.push(el('key', {}, leaf('fifths', m.keySig)));
    if (mi === 0 || (prev && !sameTime(m, prev))) attrs.push(timeElement(m));
    if (mi === 0) {
      if (staffCount > 1) attrs.push(leaf('staves', staffCount));
      part.staves.forEach((st, si) => attrs.push(clefElement(st.clef, staffCount > 1 ? si + 1 : undefined)));
    }
    const attributes = attrs.filter((a): a is XmlElement => a !== undefined);
    if (attributes.length > 0) children.push(el('attributes', {}, ...attributes));

    if (partIndex === 0) children.push(tempoDirection(m, staffCount > 1 ? 1 : undefined));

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
          const bracket = brackets.get(ei);
          if (ev.kind === 'note') {
            const r = noteElements(ev, voiceNumber, staffNumber, bracket, incoming);
            children.push(...r.elements);
            incoming = r.outgoing;
          } else {
            children.push(restElement(ev, voiceNumber, staffNumber, bracket));
            incoming = new Set<string>();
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
        el('midi-instrument', { id: `P${pi + 1}-I1` }, leaf('midi-channel', part.midiChannel + 1))
      )
    );
    for (const g of groups.filter((x) => x.last === pi).sort((a, b) => a.first - b.first)) {
      out.push(el('part-group', { type: 'stop', number: g.number }));
    }
  });
  return out;
}

/** The MusicXML document of a score as an element tree. */
export function scoreToMusicXml(score: Score): XmlElement {
  const identification = el(
    'identification',
    {},
    score.meta.composer ? leaf('creator', score.meta.composer, { type: 'composer' }) : undefined,
    score.meta.arranger ? leaf('creator', score.meta.arranger, { type: 'arranger' }) : undefined,
    el('encoding', {}, leaf('software', 'MiLaSi'))
  );
  return el(
    'score-partwise',
    { version: '4.0' },
    el('work', {}, leaf('work-title', score.meta.title)),
    identification,
    el('part-list', {}, ...partListElements(score)),
    ...score.parts.map((p, i) => partElement(score, p, i))
  );
}

/** The MusicXML text of a score (UTF-8, with the MusicXML 4.0 DOCTYPE). */
export function exportMusicXml(score: Score): string {
  return writeXml(scoreToMusicXml(score), { doctype: MUSICXML_DOCTYPE });
}
