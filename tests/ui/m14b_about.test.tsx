// SPDX-License-Identifier: GPL-3.0-or-later
// M14b-1: the About dialog and its toolbar button.
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { APP_VERSION } from '../../src/version';
import { OWNER_NAME, REPO_URL, THIRD_PARTY } from '../../src/ui/app/aboutData';
import { AboutModal } from '../../src/ui/app/modals/AboutModal';
import { I18nProvider } from '../../src/ui/i18n';
import { ToolbarFileHistory } from '../../src/ui/toolbar/ToolbarFileHistory';

const noop = () => undefined;
const about = (lang: 'tr' | 'en', isOpen = true) =>
  renderToStaticMarkup(
    <I18nProvider initialLanguage={lang}>
      <AboutModal isOpen={isOpen} onClose={noop} />
    </I18nProvider>
  );
const toolbar = (withAbout: boolean, lang: 'tr' | 'en' = 'tr') =>
  renderToStaticMarkup(
    <I18nProvider initialLanguage={lang}>
      <ToolbarFileHistory
        onOpenNewScore={noop}
        canUndo={false}
        canRedo={false}
        onUndo={noop}
        onRedo={noop}
        mode="select"
        handleButtonClick={(cb) => () => cb()}
        onOpenAbout={withAbout ? noop : undefined}
      />
    </I18nProvider>
  );

describe('M14b-1: About dialog', () => {
  it('AB1: the dialog shows name, version, licence, owner, dedication and the repository link, and is absent when closed', () => {
    expect(about('tr', false)).toBe('');
    const html = about('tr');
    expect(html).toContain('data-testid="modal-about"');
    expect(html).toContain('MiLaSi');
    expect(html).toContain(`sürüm ${APP_VERSION}`);
    expect(html).toContain('Melodic Layout Studio');
    expect(html).toContain('GPL-3.0-or-later');
    expect(html).toContain(OWNER_NAME);
    expect(html).toContain('Kızım Melis için yapılmıştır.');
    expect(html).toMatch(new RegExp(`<a href="${REPO_URL}"[^>]*rel="noopener noreferrer"`));
    const en = about('en');
    expect(en).toContain(`version ${APP_VERSION}`);
    expect(en).toContain('Made for my daughter Melis.');
  });

  it('AB2: the third-party list is the table of THIRD_PARTY_LICENSES.md, name for name and licence for licence', () => {
    const md = readFileSync('THIRD_PARTY_LICENSES.md', 'utf8');
    const rows = md
      .split('\n')
      .filter((l) => /^\| \*\*/.test(l))
      .map((l) => l.split('|').map((c) => c.trim()))
      .map((c) => ({ name: c[1].replace(/\*\*/g, ''), license: c[3] }));
    expect(rows.length).toBeGreaterThan(10);
    expect(THIRD_PARTY.map((p) => [p.name, p.license])).toEqual(rows.map((r) => [r.name, r.license]));
    const html = about('en');
    for (const r of rows) expect(html).toContain(r.name.replace('@', '@'));
  });

  it('AB3: the version in the dialog is the version of package.json', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
    expect(APP_VERSION).toBe(pkg.version);
  });

  it('AB4: the toolbar has the About button when it can open the dialog, in both languages', () => {
    expect(toolbar(false)).not.toContain('data-testid="btn-about"');
    expect(toolbar(true)).toMatch(/data-testid="btn-about"[^>]*>Hakkında</);
    expect(toolbar(true, 'en')).toMatch(/data-testid="btn-about"[^>]*>About</);
  });
});
