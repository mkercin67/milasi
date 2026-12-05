// SPDX-License-Identifier: GPL-3.0-or-later
// M14-3: the figured bass dialog and the figured bass and pedal buttons.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { COMMON_FIGURES } from '../../src/core/figuredBass';
import { FiguredBassModal } from '../../src/ui/app/modals/FiguredBassModal';
import { I18nProvider } from '../../src/ui/i18n';
import { ToolbarNotations } from '../../src/ui/toolbar/ToolbarNotations';

const noop = () => undefined;

const dialog = (text: string, hasFigures: boolean, lang: 'tr' | 'en' = 'tr', isOpen = true) =>
  renderToStaticMarkup(
    <I18nProvider initialLanguage={lang}>
      <FiguredBassModal isOpen={isOpen} onClose={noop} text={text} setText={noop} common={COMMON_FIGURES} hasFigures={hasFigures} onApply={noop} onRemove={noop} />
    </I18nProvider>
  );
const toolbar = (props: Partial<React.ComponentProps<typeof ToolbarNotations>>, lang: 'tr' | 'en' = 'tr') =>
  renderToStaticMarkup(
    <I18nProvider initialLanguage={lang}>
      <ToolbarNotations handleButtonClick={(cb) => () => cb()} {...props} />
    </I18nProvider>
  );

describe('M14-3: figured bass and pedal in the interface', () => {
  it('BU1: the dialog shows the figures as a stack in canonical form and offers the common figures', () => {
    const html = dialog('#6 4 3', false);
    expect(html).toContain('data-testid="modal-figured-bass"');
    expect(html).toMatch(/data-testid="figured-preview"[^>]*><span>♯6<\/span><span>4<\/span><span>3<\/span>/);
    for (const c of COMMON_FIGURES) expect(html).toContain(`data-testid="btn-figure-${c}"`);
    expect(html).not.toContain('data-testid="figured-rejected"');
    expect(dialog('6', false, 'tr', false)).toBe('');
  });

  it('BU2: text that is not a figure is listed as not kept, the figures before it stay in the preview', () => {
    const html = dialog('6 x 4', false);
    expect(html).toContain('data-testid="figured-rejected"');
    expect(html).toContain('x');
    expect(html).toMatch(/<span>6<\/span><span>4<\/span>/);
    expect(dialog('hello', false)).toContain('data-testid="figured-rejected"');
  });

  it('BU3: the remove button is there only to be used when the note has figures', () => {
    expect(dialog('6', false)).toMatch(/data-testid="btn-remove-figured-bass"[^>]*disabled/);
    expect(dialog('6', true)).not.toMatch(/data-testid="btn-remove-figured-bass"[^>]*disabled/);
    expect(dialog('6', true, 'en')).toContain('Figured bass');
    expect(dialog('6', true, 'tr')).toContain('Figürlü bas');
  });

  it('BU4: the toolbar has the figured bass button, and the pedal button with its style choice, in both languages', () => {
    const html = toolbar({ onOpenFiguredBass: noop, canOpenFiguredBass: true, onTogglePedal: noop, canTogglePedal: true, pedalStyle: 'text', onChangePedalStyle: noop });
    expect(html).toContain('data-testid="btn-figured-bass"');
    expect(html).toContain('data-testid="btn-pedal"');
    expect(html).toContain('data-testid="select-pedal-style"');
    expect(html).toContain('Rakam');
    expect(html).toContain('Pedal');
    expect(html).toMatch(/<option value="text" selected="">Ped\. ✱<\/option>/);
    expect(toolbar({ onOpenFiguredBass: noop, onTogglePedal: noop }, 'en')).toContain('Figures');
    expect(toolbar({})).not.toContain('btn-pedal');
  });

  it('BU5: the buttons are off while nothing is selected, and the figured bass button shows when the note has figures', () => {
    expect(toolbar({ onOpenFiguredBass: noop, onTogglePedal: noop })).toMatch(/data-testid="btn-figured-bass"[^>]*disabled/);
    expect(toolbar({ onOpenFiguredBass: noop, onTogglePedal: noop })).toMatch(/data-testid="btn-pedal"[^>]*disabled/);
    expect(toolbar({ onOpenFiguredBass: noop, canOpenFiguredBass: true, hasFiguredBass: true })).toMatch(/data-testid="btn-figured-bass"[^>]*aria-pressed="true"/);
  });
});
