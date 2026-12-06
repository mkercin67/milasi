// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Octave lines (M20), the drawing side. See docs/design/m20-ottava.md and src/core/ottava.ts.
 *
 * Two steps, both leaving the score itself alone:
 *  1. `applyOttavaWritten` returns a copy of the score in which the notes under an octave line carry their WRITTEN
 *     pitch, so the ordinary layout puts them on the right staff position (the layout never sees the sounding pitch).
 *  2. `addOttavaItems` adds the label ("8va"), the dashed line and the closing hook to the laid-out systems.
 *     8va / 15ma lines sit above the staff, 8vb / 15mb below it.
 */
import { produce } from 'immer';
import type { Pitch, Score, ScoreEvent } from '../core/model';
import { ottavaLabel, ottavaShiftAt, ottavaSpans, writtenPitch } from '../core/ottava';
import { allStaves } from '../core/staffLookup';
import { timedStaffEvents } from '../core/selection';
import { buildNoteheadIndex } from './notations';
import type { LayoutItem, LayoutResult, LayoutSystem } from './types';

const LINE_THICKNESS = 0.13;
const DASH = 0.45;
const HOOK = 0.9;
const LABEL_SIZE = 1.3;
const LABEL_GAP = 0.3;
const ABOVE_GAP = 1.8;
const BELOW_GAP = 1.8;
const LABEL_FONT = '"Times New Roman", Times, "Liberation Serif", serif';
const round = (n: number): number => Number(n.toFixed(2));

const hasOttavas = (score: Score): boolean => allStaves(score).some((s) => !!s.ottavas && s.ottavas.length > 0);

/** The score as the layout draws it: notes under an octave line at their written pitch. The same object when there is none. */
export function applyOttavaWritten(score: Score): Score {
  if (!hasOttavas(score)) return score;
  return produce(score, (draft) => {
    for (const part of draft.parts) {
      for (const staff of part.staves) {
        if (!staff.ottavas || staff.ottavas.length === 0) continue;
        const spans = ottavaSpans(score, staff.id);
        if (spans.length === 0) continue;
        const shifts = new Map<string, number>();
        for (const t of timedStaffEvents(score, staff.id)) {
          const shift = ottavaShiftAt(spans, t.startTick);
          if (shift !== 0) shifts.set(t.event.id, shift);
        }
        if (shifts.size === 0) continue;
        for (const sm of Object.values(staff.measures)) {
          for (const v of sm.voices) {
            for (const ev of v.events as ScoreEvent[]) {
              const shift = shifts.get(ev.id);
              if (shift === undefined || ev.kind !== 'note') continue;
              ev.pitches = ev.pitches.map((p: Pitch) => writtenPitch(p, shift));
              if (ev.graces) ev.graces = ev.graces.map((g) => ({ ...g, pitch: writtenPitch(g.pitch, shift) }));
            }
          }
        }
      }
    }
  });
}

/** Adds the octave line items to `systems` (mutates them; cached containers are copied before they are added to). */
export function addOttavaItems(score: Score, systems: LayoutSystem[]): void {
  if (!hasOttavas(score)) return;
  const index = buildNoteheadIndex({ systems } as LayoutResult);
  const cloned = new Set<LayoutSystem['staves'][number]>();
  const add = (sys: LayoutSystem, container: LayoutSystem['staves'][number], item: LayoutItem): void => {
    sys.items.push(item);
    if (!cloned.has(container)) {
      container.items = [...container.items];
      cloned.add(container);
    }
    container.items.push(item);
  };

  for (const staff of allStaves(score)) {
    if (!staff.ottavas || staff.ottavas.length === 0) continue;
    // Events of the staff in reading order of the first voice pass; any laid-out event can carry the line.
    const order: string[] = [];
    for (const mDef of score.measures) {
      const sm = staff.measures[mDef.id];
      if (!sm) continue;
      for (const v of sm.voices) for (const ev of v.events) order.push(ev.id);
    }
    const pos = new Map(order.map((id, i) => [id, i]));

    for (const o of staff.ottavas) {
      const a = pos.get(o.startEventId);
      const b = pos.get(o.endEventId);
      if (a === undefined || b === undefined || a >= b) continue;
      const above = o.type === '8va' || o.type === '15ma';
      // Group the laid-out events of the line by system.
      const bySystem = new Map<number, { first: NonNullable<ReturnType<typeof index.get>>; last: NonNullable<ReturnType<typeof index.get>>; hasStart: boolean; hasEnd: boolean; top: number; bottom: number }>();
      for (let i = a; i <= b; i++) {
        const nh = index.get(order[i]);
        if (!nh) continue;
        const cur = bySystem.get(nh.systemIndex);
        if (!cur) bySystem.set(nh.systemIndex, { first: nh, last: nh, hasStart: i === a, hasEnd: i === b, top: nh.topY, bottom: nh.bottomY });
        else {
          if (nh.x < cur.first.x) cur.first = nh;
          if (nh.x >= cur.last.x) cur.last = nh;
          if (i === b) cur.hasEnd = true;
          cur.top = Math.min(cur.top, nh.topY);
          cur.bottom = Math.max(cur.bottom, nh.bottomY);
        }
      }
      for (const [sysIdx, seg] of bySystem) {
        const sys = systems[sysIdx];
        if (!sys) continue;
        const container = sys.staves.find((st) => st.id === staff.id) ?? sys.staves[0]; // staff-zero-ok: single-staff layouts name their container differently
        const staffTop = seg.first.staffTop;
        const lineY = above ? round(Math.min(staffTop - ABOVE_GAP, seg.top - 1.0)) : round(Math.max(staffTop + 4 + BELOW_GAP, seg.bottom + 1.0));
        const label = ottavaLabel(o.type);
        const labelWidth = label.length * LABEL_SIZE * 0.5 + LABEL_GAP;
        const startX = seg.hasStart ? seg.first.x : seg.first.x;
        const endX = round(Math.max(seg.last.rightX + 0.3, startX + labelWidth + 1.0));
        const base = { systemIndex: sys.index, ...(sys.staves.length > 1 ? { staffId: staff.id } : {}) };
        if (seg.hasStart) {
          add(sys, container, {
            id: `${o.id}-label-${sysIdx}`,
            kind: 'text',
            type: 'ottava-label',
            text: label,
            x: round(startX),
            y: round(above ? lineY + 0.4 : lineY + 1.0),
            fontSize: LABEL_SIZE,
            fontFamily: LABEL_FONT,
            fontStyle: 'italic',
            textAnchor: 'start',
            ...base,
          });
        }
        const lineFrom = round(startX + (seg.hasStart ? labelWidth : 0));
        add(sys, container, { id: `${o.id}-line-${sysIdx}`, kind: 'line', type: 'ottava-line', x: lineFrom, y: lineY, x2: endX, y2: lineY, thickness: LINE_THICKNESS, dash: DASH, ...base });
        if (seg.hasEnd) {
          add(sys, container, { id: `${o.id}-hook-${sysIdx}`, kind: 'line', type: 'ottava-line', x: endX, y: lineY, x2: endX, y2: round(above ? lineY + HOOK : lineY - HOOK), thickness: LINE_THICKNESS, ...base });
        }
      }
    }
  }
}
