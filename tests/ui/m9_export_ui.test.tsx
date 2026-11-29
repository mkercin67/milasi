// SPDX-License-Identifier: GPL-3.0-or-later
// M9-4: the Export dialog and the toolbar button.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ExportModal } from '../../src/ui/app/modals/ExportModal';
import { I18nProvider } from '../../src/ui/i18n';
import { ToolbarFileHistory } from '../../src/ui/toolbar/ToolbarFileHistory';

const modal = (lang: 'tr' | 'en', isOpen: boolean) =>
  renderToStaticMarkup(
    <I18nProvider initialLanguage={lang}>
      <ExportModal isOpen={isOpen} onClose={() => undefined} onChoose={() => undefined} />
    </I18nProvider>
  );
const toolbar = (withExport: boolean) =>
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
        onOpenExport={withExport ? () => undefined : undefined}
      />
    </I18nProvider>
  );

describe('M9-4: export dialog', () => {
  it('EU1: the dialog lists compressed and plain MusicXML in both languages and is empty when closed', () => {
    expect(modal('tr', false)).toBe('');
    const tr = modal('tr', true);
    expect(tr).toContain('data-testid="export-mxl"');
    expect(tr).toContain('data-testid="export-musicxml"');
    expect(tr).toContain('Sıkıştırılmış MusicXML (.mxl)');
    expect(tr).toContain('MusicXML (.musicxml)');
    const en = modal('en', true);
    expect(en).toContain('Compressed MusicXML (.mxl)');
    expect(en).toContain('Close');
  });

  it('EU2: the toolbar has a Dışa aktar button only when a handler is given', () => {
    expect(toolbar(true)).toContain('data-testid="btn-export"');
    expect(toolbar(true)).toContain('Dışa aktar');
    expect(toolbar(false)).not.toContain('btn-export');
  });

  it('EU3: the dialog also offers ABC with a hint on what is not written, in both languages', () => {
    const tr = modal('tr', true);
    expect(tr).toContain('data-testid="export-abc"');
    expect(tr).toContain('ABC (.abc)');
    expect(tr).toContain('Yazılmaz');
    expect(modal('en', true)).toContain('Not written');
  });

  it('EU4: the dialog also offers MIDI with a hint that repeats are played out, in both languages', () => {
    const tr = modal('tr', true);
    expect(tr).toContain('data-testid="export-midi"');
    expect(tr).toContain('MIDI (.mid)');
    expect(tr).toContain('Tekrarlar açılarak');
    expect(modal('en', true)).toContain('Repeats are played out');
  });
});
