// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Arpeggio signs, glissando lines and trill extension lines (M22), drawn as thin filled shapes in the overlay that draws
 * slurs, hairpins and tuplet brackets (so the screen view, the page view and the print all show them).
 * See docs/design/m22-line-marks.md.
 */
import type { Score } from '../core/model';
import { allStaves } from '../core/staffLookup';
import { buildNoteheadIndex, SlurLayoutItem } from './notations';
import type { LayoutResult } from './types';

const THICKNESS = 0.14;
/** Wave of a trill line and of an arpeggio sign: half the height of the wave and the length of one period, in staff spaces. */
const TRILL_AMPLITUDE = 0.28;
const TRILL_PERIOD = 0.95;
const ARPEGGIO_AMPLITUDE = 0.22;
const ARPEGGIO_PERIOD = 0.85;
/** Width of the trill sign (`ornamentTrill`) and where its baseline lies above the wave. */
const TRILL_SIGN_WIDTH = 2.09;
const ARROW_LENGTH = 0.75;
const ARROW_HALF_WIDTH = 0.42;
const SYSTEM_END_MARGIN = 1.0;
const SYSTEM_START_X = 4.0;

const f = (n: number): string => n.toFixed(2);

/**
 * A line from (x1, y1) to (x2, y2) as a filled ribbon of the given thickness, optionally waved sideways.
 * Returns the path data (staff spaces).
 */
function ribbonPath(x1: number, y1: number, x2: number, y2: number, amplitude: number, period: number, thickness: number = THICKNESS): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 0.01) return '';
  const nx = -dy / len;
  const ny = dx / len;
  const steps = Math.max(2, Math.ceil(len / 0.1));
  const top: string[] = [];
  const bottom: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const s = (len * i) / steps;
    const wave = amplitude > 0 ? amplitude * Math.sin((2 * Math.PI * s) / period) : 0;
    const cx = x1 + (dx * i) / steps + nx * wave;
    const cy = y1 + (dy * i) / steps + ny * wave;
    top.push(`${f(cx + (nx * thickness) / 2)} ${f(cy + (ny * thickness) / 2)}`);
    bottom.push(`${f(cx - (nx * thickness) / 2)} ${f(cy - (ny * thickness) / 2)}`);
  }
  return `M${top.join('L')}L${bottom.reverse().join('L')}Z`;
}

const trianglePath = (tipX: number, tipY: number, baseY: number): string =>
  `M${f(tipX)} ${f(tipY)}L${f(tipX + ARROW_HALF_WIDTH)} ${f(baseY)}L${f(tipX - ARROW_HALF_WIDTH)} ${f(baseY)}Z`;

export function layoutLineMarks(score: Score, layout: LayoutResult): SlurLayoutItem[] {
  const out: SlurLayoutItem[] = [];
  let anyMark = false;
  for (const staff of allStaves(score)) {
    if (staff.trillLines?.length) anyMark = true;
    for (const sm of Object.values(staff.measures)) {
      for (const v of sm.voices) for (const ev of v.events) if (ev.kind === 'note' && (ev.arpeggio || ev.glissando)) anyMark = true;
    }
  }
  if (!anyMark) return out;
  const index = buildNoteheadIndex(layout);

  for (const staff of allStaves(score)) {
    // Arpeggio signs and glissando lines, voice by voice
    for (const mDef of score.measures) {
      const sm = staff.measures[mDef.id];
      if (!sm) continue;
      for (const v of sm.voices) {
        for (let i = 0; i < v.events.length; i++) {
          const ev = v.events[i];
          if (ev.kind !== 'note') continue;
          const nh = index.get(ev.id);
          if (!nh) continue;
          if (ev.arpeggio && ev.pitches.length >= 2) {
            const hasAccidental = ev.showAccidental === true || ev.pitches.some((p) => p.alter !== 0);
            const x = nh.x - 1.0 - (hasAccidental ? 1.3 : 0);
            let top = nh.minY - 0.5;
            let bottom = nh.maxY + 0.5;
            const parts: string[] = [];
            if (ev.arpeggio === 'up') {
              parts.push(trianglePath(x, top - 0.1, top + ARROW_LENGTH));
              top += ARROW_LENGTH;
            } else if (ev.arpeggio === 'down') {
              parts.push(trianglePath(x, bottom + 0.1, bottom - ARROW_LENGTH));
              bottom -= ARROW_LENGTH;
            }
            parts.unshift(ribbonPath(x, bottom, x, top, ARPEGGIO_AMPLITUDE, ARPEGGIO_PERIOD));
            out.push({ id: `arpeggio-${ev.id}`, slurId: ev.id, systemIndex: nh.systemIndex, d: parts.join('') });
          }
          if (ev.glissando) {
            // to the next note of the same voice, in the same system
            let next: (typeof v.events)[number] | undefined;
            for (let k = i + 1; k < v.events.length; k++) if (v.events[k].kind === 'note') { next = v.events[k]; break; }
            if (!next) {
              const mi = score.measures.findIndex((m) => m.id === mDef.id);
              for (let m = mi + 1; m < score.measures.length && !next; m++) {
                const nv = staff.measures[score.measures[m].id]?.voices.find((x) => x.voiceIndex === v.voiceIndex);
                next = nv?.events.find((e) => e.kind === 'note');
                if (nv && !next) break;
              }
            }
            const nn = next ? index.get(next.id) : undefined;
            if (!nn || nn.systemIndex !== nh.systemIndex) continue;
            const x1 = nh.rightX + 0.3;
            const x2 = nn.x - 0.3;
            if (x2 - x1 < 0.5) continue;
            // the line leaves from the side of the note nearer to the next one
            const rising = nn.y < nh.y;
            const y1 = nh.y + (rising ? -0.35 : 0.35);
            const y2 = nn.y + (rising ? 0.35 : -0.35);
            const d = ribbonPath(x1, y1, x2, y2, ev.glissando === 'wavy' ? 0.25 : 0, 0.9);
            if (d) out.push({ id: `glissando-${ev.id}`, slurId: ev.id, systemIndex: nh.systemIndex, d });
          }
        }
      }
    }

    // Trill extension lines: after the trill sign of the first note, to the end of the last
    for (const tl of staff.trillLines ?? []) {
      const a = index.get(tl.startEventId);
      const b = index.get(tl.endEventId);
      if (!a || !b) continue;
      const startX = (a.x + (a.rightX - a.x) / 2) + TRILL_SIGN_WIDTH / 2 + 0.1;
      const waveY = Math.min(a.staffTop - 1.0, a.topY - 1.0) - 0.5;
      if (a.systemIndex === b.systemIndex) {
        const d = ribbonPath(startX, waveY, b.rightX, waveY, TRILL_AMPLITUDE, TRILL_PERIOD);
        if (d) out.push({ id: `trillline-${tl.id}`, slurId: tl.id, systemIndex: a.systemIndex, d });
      } else {
        const sysA = layout.systems[a.systemIndex];
        const exitX = (sysA?.width ?? 70) - SYSTEM_END_MARGIN;
        const d1 = ribbonPath(startX, waveY, exitX, waveY, TRILL_AMPLITUDE, TRILL_PERIOD);
        if (d1) out.push({ id: `trillline-${tl.id}-part1`, slurId: tl.id, systemIndex: a.systemIndex, d: d1 });
        const waveY2 = Math.min(b.staffTop - 1.0, b.topY - 1.0) - 0.5;
        const d2 = ribbonPath(SYSTEM_START_X, waveY2, b.rightX, waveY2, TRILL_AMPLITUDE, TRILL_PERIOD);
        if (d2) out.push({ id: `trillline-${tl.id}-part2`, slurId: tl.id, systemIndex: b.systemIndex, d: d2 });
      }
    }
  }
  return out;
}
