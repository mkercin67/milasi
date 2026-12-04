// SPDX-License-Identifier: GPL-3.0-or-later
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_MEASURES_PER_LINE, I18nProvider, MEASURES_PER_LINE_CHOICES, parseMeasuresPerLine } from '../../src/ui/i18n';
import { COMPRESS_LIMIT, measuresPerLineOptions } from '../../src/ui/scoreView/measuresPerLine';
import { ToolbarSettings } from '../../src/ui/toolbar/ToolbarSettings';

describe('M16-2: measures per line setting', () => {
  it('MPL1: the default is four and only the offered choices are accepted', () => {
    expect(DEFAULT_MEASURES_PER_LINE).toBe(4);
    expect(MEASURES_PER_LINE_CHOICES).toEqual([0, 2, 3, 4, 5, 6]);
    expect(parseMeasuresPerLine(undefined)).toBe(4);
    expect(parseMeasuresPerLine('')).toBe(4);
    expect(parseMeasuresPerLine('7')).toBe(4);
    expect(parseMeasuresPerLine('abc')).toBe(4);
    expect(parseMeasuresPerLine('0')).toBe(0);
    expect(parseMeasuresPerLine('6')).toBe(6);
  });

  it('MPL2: automatic gives no layout options, a number gives the cap and the squeeze limit', () => {
    expect(measuresPerLineOptions(0)).toEqual({});
    expect(measuresPerLineOptions(4)).toEqual({ maxMeasuresPerSystem: 4, compressLimit: COMPRESS_LIMIT });
    expect(COMPRESS_LIMIT).toBe(0.85);
  });

  it('MPL3: the toolbar offers the setting in the continuous view with four selected, and not in the page view', () => {
    const html = renderToStaticMarkup(
      <I18nProvider initialLanguage="tr">
        <ToolbarSettings viewMode="continuous" onChangeViewMode={() => {}} />
      </I18nProvider>,
    );
    expect(html).toContain('Satırda ölçü');
    expect(html).toContain('Otomatik');
    expect(html).toMatch(/<option value="4" selected="">4<\/option>/);
    const page = renderToStaticMarkup(
      <I18nProvider initialLanguage="tr">
        <ToolbarSettings viewMode="page" onChangeViewMode={() => {}} />
      </I18nProvider>,
    );
    expect(page).not.toContain('Satırda ölçü');
  });
});
