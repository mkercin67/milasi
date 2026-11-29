// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Pagination (M7d-2): places the systems of a finished layout onto pages. Pure and deterministic; nothing is drawn here.
 * The paged view (M7d-4) and the print/PDF output (M8) both read the result.
 *
 * Coordinates are staff spaces, measured down from the top edge of the printable area of the page (inside the margins).
 */
import { defaultPageSetup, pageGeometry, resolvePageSetup, type PageGeometry } from '../core/pageSetup';
import type { Score } from '../core/model';
import { computeHeaderLayout } from './headerLayout';
import type { LayoutItem, LayoutOptions, LayoutResult, LayoutSystem } from './types';

/** Height of the running header band on pages 2 and later. */
export const RUNNING_HEADER_SP = 3.5;
/** Gap between the header (title block or running header) and the first system. */
export const HEADER_CONTENT_GAP_SP = 2;
/** Room kept above and below the drawn items of a system for slurs, dynamics, lyrics and the like. */
const TOP_PAD_SP = 3;
const BOTTOM_PAD_SP = 4;
/** Smallest clear space between two systems on a page. */
const MIN_SYSTEM_GAP_SP = 1;
/** A page is stretched (justified) only when it is fuller than this. */
const JUSTIFY_MIN_FILL = 0.7;
/** The most a single gap grows when a page is justified. */
const MAX_STRETCH_PER_GAP_SP = 6;

/** Where one system sits on a page: `y` is the system's own origin (its top staff line). */
export interface PagePlacement {
  systemIndex: number;
  y: number;
}

export interface Page {
  /** 1-based page number. */
  number: number;
  /** True on page 1: the title block of the score is drawn at the top. */
  titleBlock: boolean;
  /** Height reserved above the first system: the title block or the running header, plus a gap. */
  headerHeightSp: number;
  /** Score title for the running header (pages 2 and later); empty on page 1. */
  runningTitle: string;
  systems: PagePlacement[];
  /** Lowest point of the content on this page. */
  contentBottomSp: number;
  /** True when the gaps between the systems were stretched to fill the page. */
  justified: boolean;
  /** True when the page holds one system that is taller than the printable area (it is placed anyway). */
  oversize: boolean;
}

/** Vertical room one system needs: how far its items reach above and below its own origin. */
export interface SystemExtent {
  top: number;
  bottom: number;
}

/** Layout options that make systems exactly as wide as the printable area of the score's page. */
export function pageLayoutOptions(score: Score): LayoutOptions {
  return { width: geometryOf(score).printableWidthSp };
}

/** Page geometry of the score's page setup (the defaults when the setup is missing or cannot make a page). */
export function geometryOf(score: Score): PageGeometry {
  const g = pageGeometry(resolvePageSetup(score));
  if (g) return g;
  const fallback = pageGeometry(defaultPageSetup());
  if (!fallback) throw new Error('default page setup must give a page');
  return fallback;
}

function itemReach(it: LayoutItem): { top: number; bottom: number } {
  const lo = Math.min(it.y, it.y2 ?? it.y);
  const hi = Math.max(it.y, it.y2 ?? it.y);
  if (it.kind === 'glyph') return { top: lo - 2.5, bottom: hi + 2.5 };
  if (it.kind === 'text') return { top: lo - 1.5, bottom: hi + 0.5 };
  return { top: lo, bottom: hi };
}

/** The vertical extent of a system, with the standard room for notations above and below. */
export function systemExtent(sys: LayoutSystem): SystemExtent {
  let top = 0;
  let bottom = 0;
  for (const it of sys.items) {
    if (it.id.startsWith('header-') || it.hidden) continue;
    const r = itemReach(it);
    if (r.top < top) top = r.top;
    if (r.bottom > bottom) bottom = r.bottom;
  }
  // Distance from the first to the last staff of the system (the staves are listed top to bottom).
  const staffYs = sys.staves.map((st) => st.y);
  const lastStaff = staffYs.length > 1 ? Math.max(...staffYs) - Math.min(...staffYs) : 0;
  return {
    top: Math.max(TOP_PAD_SP, -top),
    bottom: Math.max(lastStaff + 4 + BOTTOM_PAD_SP, bottom),
  };
}

/**
 * Puts the systems of `layout` onto pages of the score's page setup. A system is never split; a measure with
 * `pageBreakBefore` starts a new page; a page that ends because the next system does not fit is stretched when it is
 * more than 70 % full (never the last page, never a page that ends at a forced break).
 */
export function paginate(layout: LayoutResult, score: Score): Page[] {
  const geo = geometryOf(score);
  const printable = geo.printableHeightSp;
  const titleHeight = computeHeaderLayout(score.meta, layout.width).height;
  const breakBefore = new Set(score.measures.filter((m) => m.pageBreakBefore).map((m) => m.id));
  const systems = layout.systems;
  const extents = systems.map(systemExtent);

  const pages: Page[] = [];
  let page: Page | undefined;
  let lastSystem = -1;

  const open = (): Page => {
    const first = pages.length === 0;
    const headerHeightSp = (first ? titleHeight : RUNNING_HEADER_SP) + HEADER_CONTENT_GAP_SP;
    const p: Page = {
      number: pages.length + 1,
      titleBlock: first,
      headerHeightSp,
      runningTitle: first ? '' : (score.meta.title ?? ''),
      systems: [],
      contentBottomSp: headerHeightSp,
      justified: false,
      oversize: false,
    };
    pages.push(p);
    return p;
  };

  const justify = (p: Page): void => {
    const n = p.systems.length;
    if (n < 2 || p.contentBottomSp / printable <= JUSTIFY_MIN_FILL) return;
    const perGap = Math.min((printable - p.contentBottomSp) / (n - 1), MAX_STRETCH_PER_GAP_SP);
    if (perGap <= 0) return;
    p.systems.forEach((pl, k) => {
      pl.y += k * perGap;
    });
    p.contentBottomSp += (n - 1) * perGap;
    p.justified = true;
  };

  for (let i = 0; i < systems.length; i++) {
    const ext = extents[i];
    // A page break on any measure also breaks the system (layoutScore), so it always sits on a system's first measure.
    const firstId = systems[i].measureIds?.[0];
    const forced = firstId !== undefined && breakBefore.has(firstId);
    if (!page) page = open();
    if (forced && page.systems.length > 0) {
      page = open();
    }
    const place = (p: Page): number => {
      if (p.systems.length === 0) return p.headerHeightSp + ext.top;
      const prev = p.systems[p.systems.length - 1];
      const pitch = systems[i].y - systems[lastSystem].y;
      return Math.max(prev.y + pitch, prev.y + extents[lastSystem].bottom + MIN_SYSTEM_GAP_SP + ext.top);
    };
    let y = place(page);
    if (y + ext.bottom > printable && page.systems.length > 0) {
      justify(page);
      page = open();
      y = place(page);
    }
    page.systems.push({ systemIndex: i, y });
    page.contentBottomSp = y + ext.bottom;
    if (page.systems.length === 1 && y + ext.bottom > printable) page.oversize = true;
    lastSystem = i;
  }
  return pages;
}
