// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Multi-measure rests (M19), a drawing view: when the score asks for it, a run of two or more empty measures is laid
 * out as one measure that carries `multiRestCount`. The score itself is never changed; the collapsed copy is used by
 * the layout only. See docs/design/m19-multi-measure-rests.md.
 */
import type { MeasureDef, Score, ScoreEvent } from '../core/model';

const PLAIN_REST_KEYS = new Set(['kind', 'id', 'baseType', 'dots', 'duration', 'wholeMeasure']);

/** A rest that fills the bar and carries nothing else (no text, fermata, chord symbol, tuplet ...). */
function isPlainBarRest(ev: ScoreEvent): boolean {
  if (ev.kind !== 'rest' || ev.wholeMeasure !== true) return false;
  return Object.entries(ev).every(([k, v]) => v === undefined || PLAIN_REST_KEYS.has(k));
}

/** True when every staff of every part has nothing but a plain bar rest in this measure, and the measure has no mark of its own. */
function isEmptyMeasure(score: Score, m: MeasureDef): boolean {
  if (m.tempo || m.rehearsal || m.repeatStart || m.volta || m.systemBreakBefore || m.pageBreakBefore || m.actualTicks !== undefined) return false;
  for (const part of score.parts) {
    for (const staff of part.staves) {
      const sm = staff.measures[m.id];
      if (!sm || sm.voices.length !== 1 || sm.voices[0].events.length !== 1 || !isPlainBarRest(sm.voices[0].events[0])) return false;
      if ((staff.clefChanges ?? []).some((c) => c.measureId === m.id)) return false;
    }
  }
  return true;
}

/** A measure that ends with the plain barline (the default, also written out as 'single') and no repeat sign leaves a run open. */
const closesNothing = (m: MeasureDef): boolean => (m.endBarline === undefined || m.endBarline === 'single') && !m.repeatEnd;

const sameSignature = (a: MeasureDef, b: MeasureDef): boolean =>
  a.timeSig.num === b.timeSig.num &&
  a.timeSig.den === b.timeSig.den &&
  a.timeSigDisplay === b.timeSigDisplay &&
  a.keySig === b.keySig &&
  JSON.stringify(a.keyAlters ?? null) === JSON.stringify(b.keyAlters ?? null);

/** The score as the layout draws it: runs of empty measures merged when `layoutSettings.multiMeasureRests` is on, else the same object. */
export function collapseMultiRests(score: Score): Score {
  if (score.layoutSettings?.multiMeasureRests !== true) return score;
  const out: MeasureDef[] = [];
  let changed = false;
  let i = 0;
  while (i < score.measures.length) {
    const first = score.measures[i];
    let j = i;
    if (isEmptyMeasure(score, first)) {
      // a measure that ends with a barline mark closes the run
      while (j + 1 < score.measures.length && closesNothing(score.measures[j])) {
        const next = score.measures[j + 1];
        if (!isEmptyMeasure(score, next) || !sameSignature(first, next)) break;
        j++;
      }
    }
    const count = j - i + 1;
    if (count >= 2) {
      const last = score.measures[j];
      const merged: MeasureDef = { ...first, multiRestCount: count };
      if (last.endBarline !== undefined) merged.endBarline = last.endBarline;
      if (last.repeatEnd) merged.repeatEnd = true;
      out.push(merged);
      changed = true;
    } else out.push(first);
    i = j + 1;
  }
  return changed ? { ...score, measures: out } : score;
}
