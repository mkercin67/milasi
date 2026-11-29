// SPDX-License-Identifier: GPL-3.0-or-later
// M9-5: the import report dialog.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { I18nProvider } from '../../src/ui/i18n';
import { ImportReportModal } from '../../src/ui/app/modals/ImportReportModal';

const view = (lang: 'tr' | 'en', issues: Array<{ code: string; count: number; where?: string }> | null) =>
  renderToStaticMarkup(
    <I18nProvider initialLanguage={lang}>
      <ImportReportModal issues={issues} onClose={() => undefined} />
    </I18nProvider>
  );

describe('M9-5: import report dialog', () => {
  it('IU1: the report dialog is empty without issues', () => {
    expect(view('tr', null)).toBe('');
    expect(view('tr', [])).toBe('');
  });

  it('IU2: each issue is listed in the chosen language with its count and first place', () => {
    const issues = [
      { code: 'chord-symbols', count: 3, where: '1:5' },
      { code: 'text-expressions', count: 1 },
    ];
    const tr = view('tr', issues);
    expect(tr).toContain('data-testid="import-issue-chord-symbols"');
    expect(tr).toContain('Akor sembolleri');
    expect(tr).toContain('3 kez');
    expect(tr).toContain('1:5');
    const en = view('en', issues);
    expect(en).toContain('Chord symbols are not supported yet');
    expect(en).toContain('3 times');
  });
});
