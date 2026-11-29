// SPDX-License-Identifier: GPL-3.0-or-later
// M8-4 acceptance: the print has exactly the pages of the page view, in order, on the paper of the score.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { setPageSetup } from '../../src/core/commands';
import type { Score } from '../../src/core/model';
import { defaultPageSetup } from '../../src/core/pageSetup';
import { layoutScore } from '../../src/layout/layoutScore';
import { pageLayoutOptions, paginate } from '../../src/layout/paginate';
import { I18nProvider } from '../../src/ui/i18n';
import { PageView } from '../../src/ui/PageView';
import { PrintSheets } from '../../src/ui/PrintJob';
import { buildBachBwv140KeyboardMm1to6, buildBachBwv140Mm1to6 } from '../fixtures/bachBwv140Mm1to6';
import { buildBeethovenOp18No1Mm1to8 } from '../fixtures/beethovenOp18No1Mm1to8';
import { buildBreidenbachMeditationMm13to21 } from '../fixtures/breidenbachMeditationMm13to21';
import { buildBreidenbachMeditationMm148to153 } from '../fixtures/breidenbachMeditationMm148to153';
import { buildBwv772Mm1to7 } from '../fixtures/bwv772Mm1to7';
import { buildHoffstetterSerenadeMm0to8 } from '../fixtures/hoffstetterSerenadeMm0to8';
import { buildK545Mm1to7 } from '../fixtures/mozartK545Mm1to7';
import { buildSchubertD547Mm1to5 } from '../fixtures/schubertD547Mm1to5';

const wrap = (node: React.ReactElement) => renderToStaticMarkup(<I18nProvider initialLanguage="en">{node}</I18nProvider>);
const A5_LANDSCAPE = { ...defaultPageSetup(), paper: 'A5' as const, orientation: 'landscape' as const };

describe('M8-4 acceptance: print equals page view', () => {
  it('PRA1: for every fixture, on A4 and on A5 landscape, the print sheets are the pages of the page view in number and order', () => {
    const fixtures: Score[] = [
      buildBeethovenOp18No1Mm1to8(),
      buildBachBwv140Mm1to6(),
      buildBachBwv140KeyboardMm1to6(),
      buildSchubertD547Mm1to5(),
      buildK545Mm1to7(),
      buildBwv772Mm1to7(),
      buildBreidenbachMeditationMm13to21(),
      buildBreidenbachMeditationMm148to153(),
      buildHoffstetterSerenadeMm0to8(),
    ];
    for (const base of fixtures) {
      for (const score of [base, setPageSetup(A5_LANDSCAPE).apply(base)]) {
        const pages = paginate(layoutScore(score, pageLayoutOptions(score)), score);
        const print = wrap(<PrintSheets score={score} />);
        const view = wrap(<PageView score={score} />);
        const numbers = (html: string) => [...html.matchAll(/data-page-number="(\d+)"/g)].map((m) => Number(m[1]));
        expect(numbers(print)).toEqual(pages.map((p) => p.number));
        expect(numbers(view)).toEqual(numbers(print));
      }
    }
  });

  it('PRA2: a score without page setup prints on A4 portrait, one with A5 landscape on 210 x 148 mm', () => {
    const score = buildK545Mm1to7();
    expect(wrap(<PrintSheets score={score} />)).toContain('width:210mm;height:297mm');
    const html = wrap(<PrintSheets score={setPageSetup(A5_LANDSCAPE).apply(score)} />);
    expect(html).toContain('width:210mm;height:148mm');
    expect(html).toContain('@page { size: 210mm 148mm; margin: 0; }');
  });
});
