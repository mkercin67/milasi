// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Printing (M8-2): one SVG sheet per page, the paper size of the score, drawn off screen and printed through the
 * browser's print dialog (which also offers "save as PDF"). Nothing of the editor (cursor, selection, click targets)
 * is drawn: the sheets come from the same layout as the page view, rendered with `forPrint`.
 */
import React, { useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { Score } from '../core/model';
import { defaultPageSetup, paperSizeMm } from '../core/pageSetup';
import { layoutScore } from '../layout/layoutScore';
import { buildPageSheet } from '../layout/pageSheet';
import { pageLayoutOptions, paginate } from '../layout/paginate';
import { PRINT_CHROME_CSS, printPageRule } from '../layout/printCss';
import { renderSvg } from '../render/renderSvg';
import { useI18n } from './i18n';

/** Staff space size used to draw the sheets; the SVG scales to the paper, so this only sets the precision. */
const PRINT_STAFF_SPACE_PX = 10;

const SheetSvg: React.FC<{ svg: SVGSVGElement }> = ({ svg }) => {
  const hostRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', '100%');
    hostRef.current?.replaceChildren(svg);
  }, [svg]);
  return <div ref={hostRef} style={{ position: 'absolute', inset: 0 }} />;
};

export const PrintSheets: React.FC<{ score: Score }> = ({ score }) => {
  const { noteNameStyle } = useI18n();
  const setup = score.pageSetup ?? defaultPageSetup();
  const size = paperSizeMm(setup) ?? { widthMm: 210, heightMm: 297 };
  const { pages, svgs } = useMemo(() => {
    const layout = layoutScore(score, { ...pageLayoutOptions(score), noteNameStyle });
    const pageList = paginate(layout, score);
    const list: SVGSVGElement[] = [];
    if (typeof document !== 'undefined') {
      pageList.forEach((_, i) => {
        const sheet = buildPageSheet(layout, pageList, i, score);
        list.push(
          renderSvg(sheet.layout, { staffSpacePx: PRINT_STAFF_SPACE_PX, score, viewBox: sheet.viewBox, forPrint: true })
        );
      });
    }
    return { pages: pageList, svgs: list };
  }, [score, noteNameStyle]);
  return (
    <div className="print-root notranslate" translate="no" data-testid="print-root">
      <style>{`${printPageRule(setup) ?? ''}\n${PRINT_CHROME_CSS}`}</style>
      {pages.map((page, i) => (
        <div
          key={page.number}
          className="print-sheet"
          data-testid="print-sheet"
          data-page-number={page.number}
          style={{ width: `${size.widthMm}mm`, height: `${size.heightMm}mm` }}
        >
          {svgs[i] && <SheetSvg svg={svgs[i]} />}
        </div>
      ))}
    </div>
  );
};

/** Mounts the print sheets in the document body, waits for the fonts, opens the print dialog, then calls `onDone`. */
export const PrintJob: React.FC<{ score: Score; onDone: () => void }> = ({ score, onDone }) => {
  useEffect(() => {
    let cancelled = false;
    const run = async (): Promise<void> => {
      if (document.fonts?.ready) await document.fonts.ready;
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      if (cancelled) return;
      window.print();
      onDone();
    };
    void run();
    return () => {
      cancelled = true;
    };
    // The job runs once for the score it was started with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return createPortal(<PrintSheets score={score} />, document.body);
};
