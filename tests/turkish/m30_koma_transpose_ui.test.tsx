// SPDX-License-Identifier: GPL-3.0-or-later
// M30: the transpose dialog offers a koma mode next to the semitone mode.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createEmptyScore } from '../../src/core/factory';
import { TransposeModal } from '../../src/ui/app/modals/TransposeModal';
import { I18nProvider } from '../../src/ui/i18n';

const render = (lang: 'tr' | 'en'): string =>
  renderToStaticMarkup(
    <I18nProvider initialLanguage={lang}>
      <TransposeModal isOpen onClose={() => undefined} score={createEmptyScore({ measures: 1 })} onApply={() => undefined} />
    </I18nProvider>
  );

describe('M30: koma mode in the transpose dialog', () => {
  it('KU1: both modes are offered, the semitone mode is the default and keeps its interval list', () => {
    const html = render('tr');
    expect(html).toContain('transpose-mode-semitone');
    expect(html).toContain('transpose-mode-koma');
    expect(html).toContain('Koma (Türk müziği)');
    expect(html).toMatch(/data-testid="transpose-mode-semitone"[^>]*checked/);
    expect(html).not.toContain('transpose-custom-komas');
    expect(render('en')).toContain('Komas (Turkish music)');
  });
});
