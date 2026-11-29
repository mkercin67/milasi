// SPDX-License-Identifier: GPL-3.0-or-later
// M8-2: print CSS, print sheets and the toolbar button.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { setPageSetup } from '../../src/core/commands';
import { createEmptyScore } from '../../src/core/factory';
import type { Score } from '../../src/core/model';
import { defaultPageSetup } from '../../src/core/pageSetup';
import { layoutScore } from '../../src/layout/layoutScore';
import { pageLayoutOptions, paginate } from '../../src/layout/paginate';
import { PRINT_CHROME_CSS, printPageRule } from '../../src/layout/printCss';
import { renderSvgToString } from '../../src/render/renderSvg';
import { I18nProvider } from '../../src/ui/i18n';
import { PrintSheets } from '../../src/ui/PrintJob';
import { ToolbarFileHistory } from '../../src/ui/toolbar/ToolbarFileHistory';

const longScore = (measures: number): Score => {
  const s = createEmptyScore({ measures });
  return { ...s, meta: { ...s.meta, title: 'Etude', composer: 'A. Composer' } };
};
const sheets = (score: Score) =>
  renderToStaticMarkup(
    <I18nProvider initialLanguage="tr">
      <PrintSheets score={score} />
    </I18nProvider>
  );
const toolbar = (withPrint: boolean) =>
  renderToStaticMarkup(
    <I18nProvider initialLanguage="tr">
      <ToolbarFileHistory
        onOpenNewScore={() => undefined}
        canUndo={false}
        canRedo={false}
        onUndo={() => undefined}
        onRedo={() => undefined}
        mode="select"
        handleButtonClick={(cb) => () => cb()}
        onPrint={withPrint ? () => undefined : undefined}
      />
    </I18nProvider>
  );

describe('M8-2: print', () => {
  it('PR1: the @page rule has the paper size after orientation, margin 0; an incomplete custom size has none', () => {
    expect(printPageRule(defaultPageSetup())).toBe('@page { size: 210mm 297mm; margin: 0; }');
    expect(printPageRule({ ...defaultPageSetup(), paper: 'A5', orientation: 'landscape' })).toBe(
      '@page { size: 210mm 148mm; margin: 0; }'
    );
    expect(printPageRule({ ...defaultPageSetup(), paper: 'Letter' })).toBe('@page { size: 215.9mm 279.4mm; margin: 0; }');
    expect(printPageRule({ ...defaultPageSetup(), paper: 'custom' })).toBeUndefined();
  });

  it('PR2: while printing everything but the print sheets is hidden, each sheet ends a page and the page is not cut to window height', () => {
    expect(PRINT_CHROME_CSS).toContain('body > *:not(.print-root) { display: none !important; }');
    expect(PRINT_CHROME_CSS).toContain('break-after: page');
    expect(PRINT_CHROME_CSS).toContain('.print-root { display: none; }');
    // the window-high, overflow-hidden page of the app must not cut the print after the first page
    expect(PRINT_CHROME_CSS).toContain('html, body { width: auto !important; height: auto !important; overflow: visible !important; }');
  });

  it('PR3: one print sheet per page, sized in millimetres, with the @page rule and without the page view hint', () => {
    const score = longScore(120);
    const layout = layoutScore(score, pageLayoutOptions(score));
    const pages = paginate(layout, score);
    const html = sheets(score);
    expect(html.match(/data-testid="print-sheet"/g)).toHaveLength(pages.length);
    expect(html).toContain('width:210mm;height:297mm');
    expect(html).toContain('@page { size: 210mm 297mm; margin: 0; }');
    expect(html).not.toContain('page-view-hint');
    const landscape = sheets(setPageSetup({ ...defaultPageSetup(), paper: 'A5', orientation: 'landscape' }).apply(score));
    expect(landscape).toContain('width:210mm;height:148mm');
  });

  it('PR4: forPrint leaves out the click targets of the string renderer, the normal output keeps them', () => {
    const score = longScore(2);
    const layout = layoutScore(score, { width: 90 });
    expect(renderSvgToString(layout, { score })).toContain('event-hit-area');
    expect(renderSvgToString(layout, { score })).toBe(renderSvgToString(layout, { score, forPrint: false }));
    expect(renderSvgToString(layout, { score, forPrint: true })).not.toContain('event-hit-area');
  });

  it('PR5: the toolbar has a Yazdır button only when a handler is given', () => {
    expect(toolbar(true)).toContain('data-testid="btn-print"');
    expect(toolbar(true)).toContain('Yazdır');
    expect(toolbar(false)).not.toContain('btn-print');
  });
});
