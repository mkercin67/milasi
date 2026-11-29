// SPDX-License-Identifier: GPL-3.0-or-later
// M7d-4: the page view and its view toggle.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createEmptyScore } from '../../src/core/factory';
import type { Score } from '../../src/core/model';
import { layoutScore } from '../../src/layout/layoutScore';
import { pageLayoutOptions, paginate } from '../../src/layout/paginate';
import { I18nProvider } from '../../src/ui/i18n';
import { PageView, visiblePageIndexes } from '../../src/ui/PageView';
import { ToolbarSettings } from '../../src/ui/toolbar/ToolbarSettings';

const longScore = (measures: number): Score => {
  const s = createEmptyScore({ measures });
  return { ...s, meta: { ...s.meta, title: 'Etude', composer: 'A. Composer' } };
};
const view = (lang: 'tr' | 'en', score: Score) =>
  renderToStaticMarkup(
    <I18nProvider initialLanguage={lang}>
      <PageView score={score} />
    </I18nProvider>
  );

describe('M7d-4: page view', () => {
  it('PV1: one sheet per page, each the size of the paper at 10 px per staff space (A4: 1200 x 1697 px)', () => {
    const score = longScore(120);
    const layout = layoutScore(score, pageLayoutOptions(score));
    const pages = paginate(layout, score);
    const html = view('tr', score);
    expect(html.match(/data-testid="page-sheet"/g)).toHaveLength(pages.length);
    expect(html).toContain('width:1200px;height:1697px');
    expect(html).toContain(`Sayfa 1 / ${pages.length}`);
    expect(html).toContain(`Sayfa ${pages.length} / ${pages.length}`);
  });

  it('PV2: only the sheets near the visible part are marked as drawn (the first page at the start)', () => {
    const html = view('en', longScore(400));
    expect(html).toMatch(/data-page-number="1" data-rendered="true"/);
    expect(html).toMatch(/data-page-number="4" data-rendered="false"/);
    expect(html).toContain('Page 1 of');
  });

  it('PV3: the read-only hint is shown in both languages', () => {
    expect(view('tr', longScore(8))).toContain('yalnızca önizleme');
    expect(view('en', longScore(8))).toContain('a preview for now');
  });

  it('PV4: visiblePageIndexes keeps a window of one screen above and two below the visible part', () => {
    expect(visiblePageIndexes(10, 1000, 0, 800)).toEqual([0, 1]);
    expect(visiblePageIndexes(10, 1000, 5000, 800)).toEqual([4, 5, 6]);
    expect(visiblePageIndexes(3, 1000, 0, 800)).toEqual([0, 1]);
    expect(visiblePageIndexes(0, 1000, 0, 800)).toEqual([]);
  });

  it('PV5: the toolbar has a view selector with Sürekli and Sayfa, set to the current view', () => {
    const html = renderToStaticMarkup(
      <I18nProvider initialLanguage="tr">
        <ToolbarSettings viewMode="page" onChangeViewMode={() => undefined} />
      </I18nProvider>
    );
    expect(html).toContain('data-testid="view-select"');
    expect(html).toContain('Sürekli');
    expect(html).toMatch(/<option value="page" selected="">Sayfa<\/option>/);
  });

  it('PV6: without a handler the selector is absent (old callers keep their toolbar)', () => {
    const html = renderToStaticMarkup(
      <I18nProvider initialLanguage="tr">
        <ToolbarSettings />
      </I18nProvider>
    );
    expect(html).not.toContain('view-select');
  });
});
