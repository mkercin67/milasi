// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Figured bass and piano pedals (M14-2): the two kinds of marks that sit under a staff.
 *
 * Under every staff the rows are, from the staff down: lyrics, figured bass, pedal. Figured bass is left-aligned with the
 * note column (a stack of up to four figures, the first nearest the staff); a pedal is "Ped." and an up sign, or a line
 * with hooks, from the start of its first event to the end of its last. See docs/design/m14-pedal-figured-bass.md.
 */
import type { Figure, FiguredBass, Pedal, Score } from '../core/model';
import { allStaves } from '../core/staffLookup';
import { buildNoteheadIndex } from './notations';
import { getGlyphAdvanceWidth } from './smufl';
import type { LayoutItem, LayoutResult, LayoutSystem } from './types';

/** Distance between the baselines of two figures of a stack, and the clear space above a row. */
export const FIGURE_STEP = 1.6;
const ROW_GAP = 0.8;
/** Height of the "Ped." glyph and of the line style's hooks. */
const PED_HEIGHT = 2.2;
const HOOK_HEIGHT = 1.0;
const LINE_THICKNESS = 0.14;
const STACK_GAP = 0.5;
/** Space the pedal row needs under the staff; the usual gap between systems already holds this much. */
const PEDAL_ROW = PED_HEIGHT + 0.8;
const GAP_ALREADY_THERE = 4.0;

/** What a score has under its staves, and the extra space between systems that needs. */
export interface BelowMarks {
  maxFigures: number;
  hasPedals: boolean;
  /** Staff spaces added to the distance between systems. */
  extra: number;
}

/** Looks through the score for figured bass and pedals (one pass over the events). */
export function scanBelowMarks(score: Score): BelowMarks {
  let maxFigures = 0;
  let hasPedals = false;
  for (const staff of allStaves(score)) {
    if (staff.pedals && staff.pedals.length > 0) hasPedals = true;
    for (const mDef of score.measures) {
      const sm = staff.measures[mDef.id];
      if (!sm) continue;
      for (const v of sm.voices) for (const ev of v.events) if (ev.figuredBass) maxFigures = Math.max(maxFigures, ev.figuredBass.figures.length);
    }
  }
  const needed = (maxFigures > 0 ? ROW_GAP + maxFigures * FIGURE_STEP : 0) + (hasPedals ? PEDAL_ROW : 0);
  return { maxFigures, hasPedals, extra: Math.max(0, needed - GAP_ALREADY_THERE) };
}

const ACCIDENTAL_GLYPH: Record<NonNullable<Figure['accidental']>, string> = {
  sharp: 'figbassSharp',
  flat: 'figbassFlat',
  natural: 'figbassNatural',
  'double-sharp': 'figbassDoubleSharp',
  'double-flat': 'figbassDoubleFlat',
};

/** Written out so the glyph generator finds the names. */
const DIGIT_GLYPHS = ['figbass0', 'figbass1', 'figbass2', 'figbass3', 'figbass4', 'figbass5', 'figbass6', 'figbass7', 'figbass8', 'figbass9'];

/** The music font has a stroked form of these numbers (the slash through the figure). */
const STROKED: Record<number, string> = { 2: 'figbass2Raised', 4: 'figbass4Raised', 5: 'figbass5Raised1', 6: 'figbass6Raised', 7: 'figbass7Raised1', 9: 'figbass9Raised' };

/** The glyphs of one figure, left to right: accidental, number (stroked when asked and drawable), plus. */
export function figureGlyphs(f: Figure): string[] {
  const out: string[] = [];
  if (f.accidental) out.push(ACCIDENTAL_GLYPH[f.accidental]);
  if (f.number !== undefined) {
    if (f.modifier === 'slash' && STROKED[f.number]) out.push(STROKED[f.number]);
    else for (const d of String(f.number)) out.push(DIGIT_GLYPHS[Number(d)]);
  }
  if (f.modifier === 'plus') out.push('figbassPlus');
  return out;
}

const figureWidth = (f: Figure): number => figureGlyphs(f).reduce((w, g) => w + getGlyphAdvanceWidth(g), 0);
const round = (n: number): number => Number(n.toFixed(2));

/** Where an event sits: its system, its column and the top line of its staff. */
interface Spot {
  systemIndex: number;
  x: number;
  rightX: number;
  staffTop: number;
  /** Lowest point of the event: notehead, stem and ledger lines. */
  bottomY: number;
}

/**
 * Adds the figured bass and pedal items to `systems` (mutates them; items of cached systems are never touched: a
 * single-staff container is copied before it is added to). Needs `scanBelowMarks` of the same score.
 */
export function addBelowMarkItems(score: Score, systems: LayoutSystem[], below: BelowMarks): void {
  if (below.maxFigures === 0 && !below.hasPedals) return;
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
    // The events of this staff in the order they sound, with where they were laid out.
    const spots: Array<{ id: string; figured?: FiguredBass; spot: Spot }> = [];
    for (const mDef of score.measures) {
      const sm = staff.measures[mDef.id];
      if (!sm) continue;
      for (const v of sm.voices) {
        for (const ev of v.events) {
          const nh = index.get(ev.id);
          if (nh) spots.push({ id: ev.id, ...(ev.figuredBass ? { figured: ev.figuredBass } : {}), spot: { systemIndex: nh.systemIndex, x: nh.x, rightX: nh.rightX, staffTop: nh.staffTop, bottomY: nh.bottomY } });
        }
      }
    }
    const hasFigures = spots.some((s) => s.figured);
    const hasPedals = !!staff.pedals && staff.pedals.length > 0;
    if (!hasFigures && !hasPedals) continue;

    const containerOf = (sys: LayoutSystem): LayoutSystem['staves'][number] => sys.staves.find((st) => st.id === staff.id) ?? sys.staves[0]; // staff-zero-ok: single-staff layouts name their container differently
    const staffIdOf = (sys: LayoutSystem): { staffId?: string } => (sys.staves.length > 1 ? { staffId: staff.id } : {});

    // Row tops per system: under the lyrics of the staff, figured bass, then the pedal.
    const figureTop = new Map<number, number>();
    const figureRows = new Map<number, number>();
    const pedalTop = new Map<number, number>();
    const lyricBottom = (sys: LayoutSystem): number => {
      let bottom = -Infinity;
      for (const it of containerOf(sys).items) if (it.id.includes('lyric-')) bottom = Math.max(bottom, it.y + 0.6);
      return bottom;
    };
    const systemsUsed = new Set<number>();
    for (const s of spots) {
      if (s.figured) {
        systemsUsed.add(s.spot.systemIndex);
        figureRows.set(s.spot.systemIndex, Math.max(figureRows.get(s.spot.systemIndex) ?? 0, s.figured.figures.length));
      }
    }
    for (const p of staff.pedals ?? []) {
      const from = spots.findIndex((s) => s.id === p.startEventId);
      const to = spots.findIndex((s) => s.id === p.endEventId);
      if (from < 0 || to < from) continue;
      for (let i = from; i <= to; i++) systemsUsed.add(spots[i].spot.systemIndex);
    }
    for (const sysIdx of systemsUsed) {
      const sys = systems[sysIdx];
      const first = spots.find((s) => s.spot.systemIndex === sysIdx);
      if (!sys || !first) continue;
      // Under the staff, and under the lowest note, stem or ledger line of the staff in this system.
      const lowest = Math.max(first.spot.staffTop + 4, ...spots.filter((s) => s.spot.systemIndex === sysIdx).map((s) => s.spot.bottomY));
      const staffBottom = lowest;
      const lyrics = lyricBottom(sys);
      const fTop = Math.max(staffBottom + 1.0, first.spot.staffTop + 4 + 1.5, lyrics + ROW_GAP);
      figureTop.set(sysIdx, fTop);
      const rows = figureRows.get(sysIdx) ?? 0;
      pedalTop.set(sysIdx, Math.max(staffBottom + 1.0, first.spot.staffTop + 4 + 1.5, lyrics + ROW_GAP, rows > 0 ? fTop + rows * FIGURE_STEP + ROW_GAP / 2 : -Infinity));
    }

    // Figured bass: a stack under the column of its event; a later stack that would touch the one before moves right.
    const rightEdge = new Map<number, number>();
    for (const s of spots) {
      if (!s.figured) continue;
      const sys = systems[s.spot.systemIndex];
      const top = figureTop.get(s.spot.systemIndex);
      if (!sys || top === undefined) continue;
      const container = containerOf(sys);
      const prev = rightEdge.get(s.spot.systemIndex);
      const x0 = prev !== undefined && s.spot.x < prev + STACK_GAP ? prev + STACK_GAP : s.spot.x;
      let widest = 0;
      s.figured.figures.forEach((fig, row) => {
        let x = x0;
        figureGlyphs(fig).forEach((g, k) => {
          const w = getGlyphAdvanceWidth(g);
          add(sys, container, {
            id: `${s.id}-fig-${row}-${k}`,
            eventId: s.id,
            systemIndex: sys.index,
            kind: 'glyph',
            glyph: g,
            type: 'figured-bass',
            x: round(x),
            y: round(top + 1.0 + row * FIGURE_STEP),
            width: w,
            ...staffIdOf(sys),
          });
          x += w;
        });
        widest = Math.max(widest, figureWidth(fig));
      });
      rightEdge.set(s.spot.systemIndex, x0 + widest);
    }

    // Pedals.
    const pedals: Pedal[] = staff.pedals ?? [];
    const startsOn = new Set(pedals.map((p) => p.startEventId));
    for (const p of pedals) {
      const a = spots.findIndex((s) => s.id === p.startEventId);
      const b = spots.findIndex((s) => s.id === p.endEventId);
      if (a < 0 || b < 0 || a > b) continue;
      const style = p.style ?? 'text';
      // A pedal whose last event starts another pedal is a change: it comes up where the next one goes down.
      const change = startsOn.has(p.endEventId) && p.endEventId !== p.startEventId;
      const changeStart = pedals.some((q) => q.endEventId === p.startEventId && q.startEventId !== p.startEventId);
      const bySystem = new Map<number, { first: Spot; last: Spot; hasStart: boolean; hasEnd: boolean }>();
      for (let i = a; i <= b; i++) {
        const spot = spots[i].spot;
        const cur = bySystem.get(spot.systemIndex);
        if (!cur) bySystem.set(spot.systemIndex, { first: spot, last: spot, hasStart: i === a, hasEnd: i === b });
        else {
          cur.last = spot;
          if (i === b) cur.hasEnd = true;
        }
      }
      for (const [sysIdx, seg] of bySystem) {
        const sys = systems[sysIdx];
        const top = pedalTop.get(sysIdx);
        if (!sys || top === undefined) continue;
        const container = containerOf(sys);
        const lineY = round(top + PED_HEIGHT - 1.0);
        const startX = seg.first.x + (seg.hasStart && changeStart ? (style === 'text' ? getGlyphAdvanceWidth('keyboardPedalUp') + 0.3 : 0) : 0);
        const endX = seg.hasEnd ? (change ? seg.last.x : seg.last.rightX + 0.3) : seg.last.rightX + 0.3;
        const base = { systemIndex: sys.index, ...staffIdOf(sys) };
        if (style === 'text') {
          if (seg.hasStart) add(sys, container, { id: `${p.id}-ped-${sysIdx}`, kind: 'glyph', glyph: 'keyboardPedalPed', type: 'pedal-down', x: round(startX), y: round(top + PED_HEIGHT), width: getGlyphAdvanceWidth('keyboardPedalPed'), ...base });
          if (seg.hasEnd) add(sys, container, { id: `${p.id}-up-${sysIdx}`, kind: 'glyph', glyph: 'keyboardPedalUp', type: 'pedal-up', x: round(endX), y: round(top + PED_HEIGHT), width: getGlyphAdvanceWidth('keyboardPedalUp'), ...base });
        } else {
          const x1 = seg.hasStart ? startX : seg.first.x;
          const x2 = seg.hasEnd ? endX : seg.last.rightX + 0.3;
          add(sys, container, { id: `${p.id}-line-${sysIdx}`, kind: 'line', type: 'pedal-line', x: round(x1), y: lineY, x2: round(Math.max(x2, x1 + 0.5)), y2: lineY, thickness: LINE_THICKNESS, ...base });
          if (seg.hasStart) {
            if (changeStart) {
              // The notch where one pedal comes up and the next goes down.
              add(sys, container, { id: `${p.id}-notch-a-${sysIdx}`, kind: 'line', type: 'pedal-line', x: round(x1 - 0.5), y: lineY, x2: round(x1), y2: round(lineY - HOOK_HEIGHT), thickness: LINE_THICKNESS, ...base });
              add(sys, container, { id: `${p.id}-notch-b-${sysIdx}`, kind: 'line', type: 'pedal-line', x: round(x1), y: round(lineY - HOOK_HEIGHT), x2: round(x1 + 0.5), y2: lineY, thickness: LINE_THICKNESS, ...base });
            } else add(sys, container, { id: `${p.id}-hook-a-${sysIdx}`, kind: 'line', type: 'pedal-line', x: round(x1), y: lineY, x2: round(x1), y2: round(lineY - HOOK_HEIGHT), thickness: LINE_THICKNESS, ...base });
          }
          if (seg.hasEnd && !change) add(sys, container, { id: `${p.id}-hook-b-${sysIdx}`, kind: 'line', type: 'pedal-line', x: round(x2), y: lineY, x2: round(x2), y2: round(lineY - HOOK_HEIGHT), thickness: LINE_THICKNESS, ...base });
        }
      }
    }
  }
}
