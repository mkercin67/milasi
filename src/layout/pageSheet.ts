// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * One sheet of the page view (M7d-4): the layout of a single page, ready for the SVG renderer.
 * Pure. The systems of the page are moved to their place on the page; the system that ends the previous page and the
 * one that starts the next are included too, but placed outside the sheet, so ties and slurs that cross a page
 * boundary are still computed and the visible half is drawn.
 */
import type { Score } from '../core/model';
import { geometryOf, type Page } from './paginate';
import type { LayoutItem, LayoutResult, LayoutSystem } from './types';

const RUNNING_FONT = '"Times New Roman", Times, "Liberation Serif", serif';

export interface PageSheet {
  layout: LayoutResult;
  /** The paper in staff spaces: x and y are the (negative) margins, so the printable area starts at (0, 0). */
  viewBox: { x: number; y: number; width: number; height: number };
  page: Page;
}

/** The layout of page `pageIndex` (0-based) of `pages`, which `paginate(layout, score)` produced. */
export function buildPageSheet(layout: LayoutResult, pages: Page[], pageIndex: number, score: Score): PageSheet {
  const geo = geometryOf(score);
  const page = pages[pageIndex];
  const systems: LayoutSystem[] = [];
  const add = (systemIndex: number, y: number, extraItems: LayoutItem[] = []): void => {
    const src = layout.systems[systemIndex];
    const dy = y - src.y;
    const items =
      extraItems.length > 0 || (pageIndex === 0 && systemIndex === 0)
        ? [
            // The title block keeps its place at the top of the page: its items are relative to the first system.
            ...src.items.map((it) => (it.id.startsWith('header-') ? { ...it, y: it.y - dy } : it)),
            ...extraItems,
          ]
        : src.items;
    systems.push({ ...src, index: systems.length, y, items });
  };

  if (pageIndex > 0) {
    const prev = pages[pageIndex - 1].systems;
    const last = prev[prev.length - 1];
    if (last) add(last.systemIndex, last.y - geo.heightSp);
  }
  page.systems.forEach((pl, k) => {
    const extra: LayoutItem[] = [];
    if (k === 0 && !page.titleBlock) {
      const baseline = 1.6 - pl.y;
      extra.push({
        id: `page-${page.number}-running-title`,
        kind: 'text',
        text: page.runningTitle,
        x: 0,
        y: baseline,
        textAnchor: 'start',
        fontSize: 1.1,
        fontStyle: 'italic',
        fontFamily: RUNNING_FONT,
      });
      extra.push({
        id: `page-${page.number}-number`,
        kind: 'text',
        text: String(page.number),
        x: geo.printableWidthSp,
        y: baseline,
        textAnchor: 'end',
        fontSize: 1.1,
        fontFamily: RUNNING_FONT,
      });
    }
    add(pl.systemIndex, pl.y, extra);
  });
  if (pageIndex < pages.length - 1) {
    const first = pages[pageIndex + 1].systems[0];
    if (first) add(first.systemIndex, first.y + geo.heightSp);
  }

  return {
    layout: { ...layout, systems, items: [] },
    viewBox: { x: -geo.margins.left, y: -geo.margins.top, width: geo.widthSp, height: geo.heightSp },
    page,
  };
}
