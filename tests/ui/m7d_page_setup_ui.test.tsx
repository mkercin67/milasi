// SPDX-License-Identifier: GPL-3.0-or-later
// M7d-3: the Page Setup dialog and the break buttons of the toolbar.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { defaultPageSetup } from '../../src/core/pageSetup';
import { PageSetupModal } from '../../src/ui/app/modals/PageSetupModal';
import { I18nProvider } from '../../src/ui/i18n';
import { ToolbarFileHistory } from '../../src/ui/toolbar/ToolbarFileHistory';

const modal = (lang: 'tr' | 'en', isOpen: boolean, setup = defaultPageSetup()) =>
  renderToStaticMarkup(
    <I18nProvider initialLanguage={lang}>
      <PageSetupModal isOpen={isOpen} onClose={() => undefined} setup={setup} onSave={() => undefined} />
    </I18nProvider>
  );

const toolbar = (props: { isSystemBreak?: boolean; isPageBreak?: boolean }) =>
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
        onOpenPageSetup={() => undefined}
        onToggleSystemBreak={() => undefined}
        onTogglePageBreak={() => undefined}
        {...props}
      />
    </I18nProvider>
  );

describe('M7d-3: Page Setup dialog and break buttons', () => {
  it('PU1: the dialog is absent when closed and shows A4, 15 mm margins and 7 mm staff height when open', () => {
    expect(modal('tr', false)).toBe('');
    const html = modal('tr', true);
    expect(html).toContain('data-testid="page-setup-dialog"');
    expect(html).toContain('Sayfa Ayarı');
    expect(html).toContain('value="A4"');
    expect(html).toMatch(/data-testid="page-setup-margin-top"[^>]*value="15"/);
    expect(html).toMatch(/data-testid="page-setup-staff-height"[^>]*value="7"/);
    expect(html).not.toContain('page-setup-problem');
    expect(html).not.toContain('page-setup-width');
  });

  it('PU2: a custom paper shows the width and height fields', () => {
    const html = modal('en', true, { ...defaultPageSetup(), paper: 'custom', widthMm: 150, heightMm: 220 });
    expect(html).toContain('Page Setup');
    expect(html).toMatch(/data-testid="page-setup-width"[^>]*value="150"/);
    expect(html).toMatch(/data-testid="page-setup-height"[^>]*value="220"/);
  });

  it('PU3: a setup that cannot make a page shows the message and disables Apply', () => {
    const html = modal('en', true, { ...defaultPageSetup(), staffHeightMm: 1 });
    expect(html).toContain('page-setup-problem');
    expect(html).toMatch(/data-testid="page-setup-save"[^>]*disabled/);
  });

  it('PU4: the toolbar has Satır Sonu, Sayfa Sonu and Sayfa Ayarı; the break buttons show their state', () => {
    const off = toolbar({});
    expect(off).toContain('data-testid="btn-system-break"');
    expect(off).toContain('data-testid="btn-page-break"');
    expect(off).toContain('data-testid="btn-page-setup"');
    expect(off).toContain('Satır Sonu');
    expect(off).toContain('Sayfa Sonu');
    expect(off).toMatch(/data-testid="btn-system-break"[^>]*aria-pressed="false"/);
    const on = toolbar({ isSystemBreak: true, isPageBreak: true });
    expect(on).toMatch(/data-testid="btn-system-break"[^>]*aria-pressed="true"/);
    expect(on).toMatch(/data-testid="btn-page-break"[^>]*aria-pressed="true"/);
  });
});
