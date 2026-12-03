// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Layout of text marks and bowing signs (Milestone 10-2).
 *
 * Runs as a post-pass inside `layoutScore`, before skyline spacing, so the marks:
 *  - are ordinary layout items (ScoreView, page view and print draw them without extra code),
 *  - take part in the skyline spacing between staves and in the header clearance of system 0.
 *
 * M12 adds chord symbols (text above the staff, left-aligned with the note column) and fingering numbers (music-font
 * digits: above a single note, below it on a bass-clef staff, left of each notehead of a chord) to the same pass.
 *
 * Placement rules (staff spaces, y grows downward, staff lines are 0..4):
 *  - A mark is centred on its event column. Above marks sit above the staff and clear of the stem, of the
 *    articulations drawn above the note, of an ornament and of a fermata above. A bowing sign sits closest to
 *    the note, text marks stack above it.
 *  - Below marks sit under the staff and under the dynamic or lyrics of the event.
 *  - Marks of the same staff and side that would overlap are pushed to the right (never overprinted).
 */

import { formatChordSymbol } from '../core/chordSymbol';
import { clefAtMeasureStart } from '../core/clef';
import type { Score } from '../core/model';
import { allStaves } from '../core/staffLookup';
import { NOTEHEAD_WIDTH } from './layoutPrimitives';
import { buildNoteheadIndex } from './notations';
import { pitchToStaffPosition } from './pitch';
import type { LayoutItem, LayoutResult, LayoutSystem } from './types';

const MARK_FONT_FAMILY = '"Times New Roman", Times, "Liberation Serif", serif';
/** Font size of text marks in staff spaces (same family as tempo text). */
const MARK_FONT_SIZE = 1.3;
/** Average advance of one character of the mark font, as a fraction of the font size (italic Times). */
const CHAR_WIDTH_EM = 0.46;
/** Chord symbols (M12): upright serif, a little larger than text marks. */
const CHORD_FONT_SIZE = 1.7;
const CHORD_CHAR_WIDTH_EM = 0.55;
/** Fingering digits (Bravura fingering0..5): about one staff space tall and 0.9 wide. */
const FINGER_HEIGHT = 1.0;
const FINGER_WIDTH = 0.9;
const FINGER_GAP = 0.35;
const FINGER_GLYPHS = ['fingering0', 'fingering1', 'fingering2', 'fingering3', 'fingering4', 'fingering5'] as const;
/** Smallest gap between two marks that sit side by side. */
const MARK_GAP = 0.6;
const ABOVE_GAP = 1.0;
const BELOW_GAP = 1.0;
/** Bravura stringsDownBow / stringsUpBow are 1.248 sp wide and 1.272 sp tall. */
const BOW_WIDTH = 1.248;
const BOW_HEIGHT = 1.272;
const BOW_GAP = 0.5;
/** Extra height taken by an ornament sign and by a fermata above the note. */
const ORNAMENT_LIFT = 2.0;
const FERMATA_LIFT = 1.8;
const ARTIC_STEP = 1.0;
const ARTIC_BASE = 1.3;
/** Baseline of the dynamic and of the first lyric row below the staff top line (see notations.ts). */
const DYNAMIC_BASELINE = 6.5;
const LYRIC_ROW = 2.0;

/** Estimated width of a mark in staff spaces (no DOM measurement in layout code). */
export function estimateMarkWidth(text: string, fontSize: number = MARK_FONT_SIZE, charWidthEm: number = CHAR_WIDTH_EM): number {
  return Math.max(fontSize, text.length * fontSize * charWidthEm);
}

interface Pending {
  systemIndex: number;
  staffKey: string;
  above: boolean;
  centre: number;
  width: number;
  item: LayoutItem;
  container: LayoutSystem['staves'][number];
  multi: boolean;
  /** Left edge for items that are aligned to the note column instead of centred (chord symbols). */
  left?: number;
}

/**
 * Adds text marks and bowing signs to the items of `systems`. Mutates the systems (adds items to
 * `system.items` and to the staff container of the event); cached system items are never touched.
 */
export function addMarkItems(score: Score, systems: LayoutSystem[]): void {
  let any = false;
  for (const staff of allStaves(score)) {
    for (const mDef of score.measures) {
      const sm = staff.measures[mDef.id];
      if (!sm) continue;
      for (const v of sm.voices) {
        for (const ev of v.events) {
          if ((ev.texts && ev.texts.length > 0) || ev.chordSymbol || (ev.kind === 'note' && (ev.bowing || ev.pitches.some((p) => p.fingering !== undefined)))) any = true;
        }
      }
    }
  }
  if (!any) return;

  const index = buildNoteheadIndex({ systems } as LayoutResult);
  const pending: Pending[] = [];
  // Items of one staff measure are laid out per event; chord fingers need the noteheads of a chord one by one.
  // Chord symbols of one staff share one row (M12-2); the items stacked above each one move with it.
  const chordRows: Array<{ p: Pending; chain: Pending[] }> = [];
  let headsByEvent: Map<string, LayoutItem[]> | undefined;
  const heads = (): Map<string, LayoutItem[]> => {
    if (!headsByEvent) {
      headsByEvent = new Map();
      for (const sys of systems) {
        for (const it of sys.items) {
          if (it.kind === 'glyph' && it.eventId && it.glyph?.startsWith('notehead')) {
            const list = headsByEvent.get(it.eventId) ?? [];
            list.push(it);
            headsByEvent.set(it.eventId, list);
          }
        }
      }
    }
    return headsByEvent;
  };

  for (const staff of allStaves(score)) {
    for (const mDef of score.measures) {
      const sm = staff.measures[mDef.id];
      if (!sm) continue;
      for (const v of sm.voices) {
        for (const ev of v.events) {
          const texts = ev.texts ?? [];
          const bowing = ev.kind === 'note' ? ev.bowing : undefined;
          const fingered = ev.kind === 'note' ? ev.pitches.map((p, i) => ({ i, finger: p.fingering })).filter((f) => f.finger !== undefined) : [];
          if (texts.length === 0 && !bowing && !ev.chordSymbol && fingered.length === 0) continue;
          const nh = index.get(ev.id);
          if (!nh) continue;
          const sys = systems[nh.systemIndex];
          if (!sys) continue;
          const container = sys.staves.find((st) => st.id === staff.id) ?? sys.staves[0]; // staff-zero-ok: single-staff layouts name their container differently
          const multi = sys.staves.length > 1;
          const staffId = multi ? staff.id : undefined;
          const centre = nh.x + (nh.rightX - nh.x) / 2;

          // Top of the free space above the event, then lifted over what the other layers draw there.
          let top = Math.min(nh.staffTop - ABOVE_GAP, nh.topY - ABOVE_GAP);
          if (ev.kind === 'note') {
            const articCount = ev.articulations?.length ?? 0;
            if (articCount > 0 && nh.stemDirection === 'down') {
              top = Math.min(top, nh.minY - articCount * ARTIC_STEP - ARTIC_BASE);
            }
            if (ev.ornament) top -= ORNAMENT_LIFT;
          }
          if (ev.fermata === 'above') top -= FERMATA_LIFT;

          // Fingering (M12). The digits sit closest to the note; whatever else is above stacks over them.
          let bottomFinger = -Infinity;
          if (ev.kind === 'note' && fingered.length > 0) {
            const addFinger = (i: number, y: number, x: number): void => {
              const finger = ev.pitches[i].fingering as number;
              pending.push({
                systemIndex: nh.systemIndex,
                staffKey: staff.id,
                above: true,
                centre: x,
                width: FINGER_WIDTH,
                multi,
                container,
                left: x,
                item: {
                  id: `${ev.id}-finger-${i}`,
                  eventId: ev.id,
                  systemIndex: nh.systemIndex,
                  kind: 'glyph',
                  glyph: FINGER_GLYPHS[finger],
                  type: 'finger',
                  x: 0,
                  y: Number(y.toFixed(2)),
                  ...(staffId ? { staffId } : {}),
                },
              });
            };
            if (ev.pitches.length === 1) {
              const below = clefAtMeasureStart(score, staff, mDef.id).sign === 'F';
              const x = nh.x + NOTEHEAD_WIDTH / 2 - FINGER_WIDTH / 2;
              if (below) {
                const y = nh.bottomY + FINGER_GAP + FINGER_HEIGHT;
                bottomFinger = y + FINGER_GAP;
                addFinger(0, y, x);
              } else {
                const articCount = ev.articulations?.length ?? 0;
                let base = nh.topY;
                if (articCount > 0 && nh.stemDirection === 'down') base = Math.min(base, nh.minY - articCount * ARTIC_STEP - ARTIC_BASE);
                if (ev.ornament || ev.fermata === 'above') base = Math.min(base, top);
                const y = base - FINGER_GAP;
                top = Math.min(top, y - FINGER_HEIGHT - FINGER_GAP);
                addFinger(0, y, x);
              }
            } else {
              // A chord: each digit left of its notehead (and of its accidental). Noteheads are laid out from the lowest
              // tone up, so the tones are sorted the same way to find the notehead of a pitch.
              const clef = clefAtMeasureStart(score, staff, mDef.id);
              const order = ev.pitches.map((_, i) => i).sort((a, b) => pitchToStaffPosition(ev.pitches[a], clef) - pitchToStaffPosition(ev.pitches[b], clef));
              const eventHeads = heads().get(ev.id) ?? [];
              const eventItems = sys.items.filter((it) => it.eventId === ev.id && it.id.includes('-acc-'));
              for (const { i } of fingered) {
                const rank = order.indexOf(i);
                const head = eventHeads[rank];
                if (!head) continue;
                const acc = eventItems.find((it) => it.id === `${ev.id}-acc-${rank}`);
                const stemLeft = nh.stemDirection === 'down' ? 0.3 : 0;
                const right = (acc ? acc.x : head.x) - FINGER_GAP - (acc ? 0 : stemLeft);
                addFinger(i, head.y + FINGER_HEIGHT / 2, right - FINGER_WIDTH);
              }
            }
          }

          if (bowing) {
            pending.push({
              systemIndex: nh.systemIndex,
              staffKey: staff.id,
              above: true,
              centre,
              width: BOW_WIDTH,
              multi,
              container,
              item: {
                id: `${ev.id}-bowing`,
                eventId: ev.id,
                systemIndex: nh.systemIndex,
                kind: 'glyph',
                glyph: bowing === 'down' ? 'stringsDownBow' : 'stringsUpBow',
                type: `bowing-${bowing}`,
                x: 0,
                y: Number(top.toFixed(2)),
                ...(staffId ? { staffId } : {}),
              },
            });
            top -= BOW_HEIGHT + BOW_GAP;
          }

          // Chord symbol (M12): left-aligned with the note column, above the bow sign and below the text marks.
          let chordRec: { p: Pending; chain: Pending[] } | undefined;
          if (ev.chordSymbol) {
            const text = formatChordSymbol(ev.chordSymbol);
            const chordP: Pending = {
              systemIndex: nh.systemIndex,
              staffKey: staff.id,
              above: true,
              centre: nh.x,
              width: estimateMarkWidth(text, CHORD_FONT_SIZE, CHORD_CHAR_WIDTH_EM),
              multi,
              container,
              left: nh.x - 0.2,
              item: {
                id: `${ev.id}-chord`,
                eventId: ev.id,
                systemIndex: nh.systemIndex,
                kind: 'text',
                text,
                type: 'chord-symbol',
                x: 0,
                y: Number((top - 0.5).toFixed(2)),
                fontSize: CHORD_FONT_SIZE,
                fontFamily: MARK_FONT_FAMILY,
                fontStyle: 'normal',
                textAnchor: 'start',
                ...(staffId ? { staffId } : {}),
              },
            };
            pending.push(chordP);
            chordRec = { p: chordP, chain: [] };
            chordRows.push(chordRec);
            top -= CHORD_FONT_SIZE * 1.2;
          }

          // Below side starts under the event, the staff, the articulations below and the dynamic / lyrics.
          let bottom = Math.max(nh.staffTop + 4 + BELOW_GAP, nh.bottomY + BELOW_GAP, bottomFinger + BELOW_GAP);
          if (ev.kind === 'note') {
            const articCount = ev.articulations?.length ?? 0;
            if (articCount > 0 && nh.stemDirection !== 'down') {
              bottom = Math.max(bottom, nh.maxY + articCount * ARTIC_STEP + ARTIC_BASE);
            }
            if (ev.dynamic) bottom = Math.max(bottom, nh.staffTop + DYNAMIC_BASELINE + 2.2);
            if (ev.lyrics && ev.lyrics.length > 0) {
              bottom = Math.max(bottom, nh.staffTop + DYNAMIC_BASELINE + ev.lyrics.length * LYRIC_ROW);
            }
          }
          if (ev.fermata === 'below') bottom += FERMATA_LIFT;

          let aboveCount = 0;
          let belowCount = 0;
          texts.forEach((mark, i) => {
            const fs = MARK_FONT_SIZE;
            const above = mark.placement === 'above';
            const step = fs * 1.2;
            const y = above ? top - aboveCount * step - 0.5 : bottom + fs * 0.8 + belowCount * step;
            if (above) aboveCount++;
            else belowCount++;
            const tp: Pending = {
              systemIndex: nh.systemIndex,
              staffKey: staff.id,
              above,
              centre,
              width: estimateMarkWidth(mark.text, fs),
              multi,
              container,
              item: {
                id: `${ev.id}-text-${i}`,
                eventId: ev.id,
                systemIndex: nh.systemIndex,
                kind: 'text',
                text: mark.text,
                type: `text-${mark.style}`,
                x: 0,
                y: Number(y.toFixed(2)),
                fontSize: fs,
                fontFamily: MARK_FONT_FAMILY,
                fontStyle: mark.style === 'plain' ? 'normal' : 'italic',
                textAnchor: 'start',
                ...(staffId ? { staffId } : {}),
              },
            };
            pending.push(tp);
            if (above && chordRec) chordRec.chain.push(tp);
          });
        }
      }
    }
  }

  // Chord symbols of a staff in one system stand on one line, the highest one any of them needs (the lead-sheet look);
  // what was stacked above a symbol moves up with it.
  const rowTop = new Map<string, number>();
  for (const { p } of chordRows) {
    const key = `${p.systemIndex}|${p.staffKey}`;
    rowTop.set(key, Math.min(rowTop.get(key) ?? Infinity, p.item.y));
  }
  for (const { p, chain } of chordRows) {
    const target = rowTop.get(`${p.systemIndex}|${p.staffKey}`) as number;
    const delta = p.item.y - target;
    if (delta <= 0) continue;
    p.item.y = Number(target.toFixed(2));
    for (const t of chain) t.item.y = Number((t.item.y - delta).toFixed(2));
  }

  // Horizontal placement: centred on the column, pushed right when two marks of the same row would touch.
  // Texts only compete with texts: a bowing sign is narrow and stacks on its own row.
  pending.sort((a, b) => a.centre - b.centre);
  const rightEdge = new Map<string, number>();
  // A single-staff container shares its item array with the system layout cache: copy it before adding.
  const cloned = new Set<LayoutSystem['staves'][number]>();
  for (const p of pending) {
    const isText = p.item.kind === 'text';
    let x = p.left ?? p.centre - p.width / 2;
    if (isText) {
      const key = `${p.systemIndex}|${p.staffKey}|${p.above ? 'a' : 'b'}|${p.item.y}`;
      const prev = rightEdge.get(key);
      if (prev !== undefined && x < prev + MARK_GAP) x = prev + MARK_GAP;
      rightEdge.set(key, x + p.width);
    }
    p.item.x = Number(x.toFixed(2));
    const sys = systems[p.systemIndex];
    sys.items.push(p.item);
    if (!cloned.has(p.container)) {
      p.container.items = [...p.container.items];
      cloned.add(p.container);
    }
    p.container.items.push(p.item);
  }
}

/** Room left of a notehead for its accidental, and the extra height an accidental has above the head. */
const REHEARSAL_ACCIDENTAL_LEFT = 1.8;
const REHEARSAL_ACCIDENTAL_RISE = 1.2;
/** Smallest clear gap between the bottom of a rehearsal box and what sits under it. */
const REHEARSAL_CLEARANCE = 0.6;

/**
 * Lifts every rehearsal mark (box and letter) that would touch the music under it (M10).
 * The mark is first placed at a fixed height above the staff; a high note, its accidental, a ledger line or a text
 * mark above the note can reach into that space. Only the first staff of the system is looked at, and only the
 * columns that overlap the box horizontally. Items are replaced, never mutated (cache safety).
 */
export function liftRehearsalBoxes(systems: LayoutSystem[]): void {
  if (!systems.some((s) => s.items.some((it) => it.id.startsWith('rehearsal-')))) return;
  const index = buildNoteheadIndex({ systems } as LayoutResult);

  systems.forEach((sys, sysIdx) => {
    const groups = new Map<string, LayoutItem[]>();
    for (const it of sys.items) {
      if (!it.id.startsWith('rehearsal-')) continue;
      let key: string;
      const box = /^rehearsal-box-(top|bottom|left|right)-(.*)$/.exec(it.id);
      if (box) key = box[2];
      else key = it.id.slice('rehearsal-'.length);
      const list = groups.get(key) ?? [];
      list.push(it);
      groups.set(key, list);
    }
    if (groups.size === 0) return;

    const firstStaffTop = Math.min(...Array.from(index.values()).filter((n) => n.systemIndex === sysIdx).map((n) => n.staffTop), 0);
    const replacements = new Map<string, LayoutItem>();

    for (const items of groups.values()) {
      const lines = items.filter((it) => it.kind === 'line');
      if (lines.length === 0) continue;
      const x1 = Math.min(...lines.map((l) => l.x));
      const x2 = Math.max(...lines.map((l) => l.x2 ?? l.x));
      const bottom = Math.max(...lines.map((l) => Math.max(l.y ?? 0, l.y2 ?? 0)));

      // Highest point of anything under the box, in the columns that overlap it.
      let obstacle = Infinity;
      for (const nh of index.values()) {
        if (nh.systemIndex !== sysIdx || nh.staffTop !== firstStaffTop) continue;
        if (nh.rightX < x1 || nh.x - REHEARSAL_ACCIDENTAL_LEFT > x2) continue;
        obstacle = Math.min(obstacle, nh.topY - REHEARSAL_ACCIDENTAL_RISE);
      }
      for (const it of sys.items) {
        if (it.id.startsWith('rehearsal-') || it.kind === 'line' || !it.eventId) continue;
        if (!(it.type?.startsWith('text-') || it.type?.startsWith('bowing-') || it.type === 'chord-symbol' || it.type === 'finger')) continue;
        const width =
          it.type === 'chord-symbol'
            ? estimateMarkWidth(it.text ?? '', it.fontSize ?? CHORD_FONT_SIZE, CHORD_CHAR_WIDTH_EM)
            : it.kind === 'text'
              ? estimateMarkWidth(it.text ?? '', it.fontSize ?? MARK_FONT_SIZE)
              : it.type === 'finger'
                ? FINGER_WIDTH
                : BOW_WIDTH;
        if (it.x + width < x1 || it.x > x2) continue;
        if (it.staffId && it.staffId !== sys.staves[0]?.id) continue; // staff-zero-ok: first staff of the system carries the rehearsal mark
        const top = it.kind === 'text' ? it.y - (it.fontSize ?? MARK_FONT_SIZE) : it.type === 'finger' ? it.y - FINGER_HEIGHT : it.y - BOW_HEIGHT;
        obstacle = Math.min(obstacle, top);
      }
      if (!Number.isFinite(obstacle)) continue;
      const lift = bottom - (obstacle - REHEARSAL_CLEARANCE);
      if (lift <= 0) continue;
      for (const it of items) {
        replacements.set(it.id, {
          ...it,
          y: it.y - lift,
          ...(it.y2 !== undefined ? { y2: it.y2 - lift } : {}),
        });
      }
    }
    if (replacements.size === 0) return;

    const swap = (arr: LayoutItem[]): LayoutItem[] => arr.map((it) => replacements.get(it.id) ?? it);
    sys.items = swap(sys.items);
    for (const st of sys.staves) st.items = swap(st.items);
  });
}
