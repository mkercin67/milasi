// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Page view (M7d-4): the score on paper sheets. Read-only in this version: editing happens in the continuous view.
 * Only the sheets near the visible part are drawn; the others are empty paper of the right size.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Score } from '../core/model';
import { layoutScore } from '../layout/layoutScore';
import { buildPageSheet } from '../layout/pageSheet';
import { geometryOf, pageLayoutOptions, paginate } from '../layout/paginate';
import { renderSvg } from '../render/renderSvg';
import { useI18n } from './i18n';

/** Space between two sheets on screen. */
const SHEET_GAP_PX = 24;
/** Height of the caption under each sheet. */
const CAPTION_PX = 22;

export interface PageViewProps {
  score: Score;
}

/** Indexes of the sheets to draw: those that touch the window around the visible part (one screen above and below). */
export function visiblePageIndexes(pageCount: number, pagePx: number, scrollTop: number, viewportPx: number): number[] {
  const stride = pagePx + SHEET_GAP_PX + CAPTION_PX;
  const from = scrollTop - viewportPx;
  const to = scrollTop + 2 * viewportPx;
  const out: number[] = [];
  for (let i = 0; i < pageCount; i++) {
    const top = i * stride;
    if (top + pagePx >= from && top <= to) out.push(i);
  }
  return out;
}

const SheetSvg: React.FC<{ svg: SVGSVGElement }> = ({ svg }) => {
  const hostRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    hostRef.current?.replaceChildren(svg);
  }, [svg]);
  return <div ref={hostRef} style={{ position: 'absolute', inset: 0, color: '#0f172a' }} />;
};

export const PageView: React.FC<PageViewProps> = ({ score }) => {
  const { t, zoom, noteNameStyle } = useI18n();
  const staffSpacePx = 10 * zoom;
  const [scrollTop, setScrollTop] = useState(0);

  const layout = useMemo(
    () => layoutScore(score, { ...pageLayoutOptions(score), noteNameStyle }),
    [score, noteNameStyle]
  );
  const pages = useMemo(() => paginate(layout, score), [layout, score]);
  const geo = useMemo(() => geometryOf(score), [score]);

  const widthPx = Math.round(geo.widthSp * staffSpacePx);
  const heightPx = Math.round(geo.heightSp * staffSpacePx);
  const viewportPx = typeof window === 'undefined' ? 800 : window.innerHeight;
  const visible = useMemo(
    () => new Set(visiblePageIndexes(pages.length, heightPx, scrollTop, viewportPx)),
    [pages.length, heightPx, scrollTop, viewportPx]
  );

  const svgs = useMemo(() => {
    const map = new Map<number, SVGSVGElement>();
    if (typeof document === 'undefined') return map;
    for (const i of visible) {
      const sheet = buildPageSheet(layout, pages, i, score);
      map.set(i, renderSvg(sheet.layout, { staffSpacePx, score, viewBox: sheet.viewBox }));
    }
    return map;
  }, [visible, layout, pages, score, staffSpacePx]);

  return (
    <div
      data-testid="page-view"
      className="notranslate"
      translate="no"
      onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
      style={{
        flex: 1,
        overflow: 'auto',
        padding: '1.5rem 2rem',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: `${SHEET_GAP_PX}px`,
        backgroundColor: '#cbd5e1',
        minHeight: 0,
        userSelect: 'none',
      }}
    >
      <div data-testid="page-view-hint" style={{ fontSize: '0.8rem', color: '#475569', flex: 'none' }}>
        {t('pageView.readOnlyHint')}
      </div>
      {pages.map((page, i) => (
        <div key={page.number} style={{ flex: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
          <div
            data-testid="page-sheet"
            data-page-number={page.number}
            data-rendered={visible.has(i) ? 'true' : 'false'}
            style={{
              position: 'relative',
              width: `${widthPx}px`,
              height: `${heightPx}px`,
              backgroundColor: '#ffffff',
              boxShadow: '0 2px 10px rgba(15, 23, 42, 0.25)',
              overflow: 'hidden',
            }}
          >
            {svgs.get(i) && <SheetSvg svg={svgs.get(i) as SVGSVGElement} />}
          </div>
          <div style={{ height: `${CAPTION_PX - 4}px`, fontSize: '0.75rem', color: '#475569' }}>
            {t('pageView.pageLabel', { n: page.number, total: pages.length })}
          </div>
        </div>
      ))}
    </div>
  );
};
