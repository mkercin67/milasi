// SPDX-License-Identifier: GPL-3.0-or-later
// M31: the workspace (focus mode keys, toolbar layout, work width, shortcut guide).
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createEmptyScore } from '../../src/core/factory';
import { Toolbar } from '../../src/ui/Toolbar';
import { ShortcutsModal } from '../../src/ui/app/modals/ShortcutsModal';
import { parseToolbarLayout, parseWorkWidth, workWidthSpaces } from '../../src/ui/app/useWorkspace';
import { I18nProvider } from '../../src/ui/i18n';
import enMessages from '../../src/ui/i18n/locales/en.json';
import trMessages from '../../src/ui/i18n/locales/tr.json';
import { mapKeyEvent } from '../../src/ui/keymap';
import { actionLabelKey, allActionLabelKeys, chordText, entriesOfKey } from '../../src/ui/shortcutGuide';

const noop = (): void => undefined;
const workspace = (layout: 'classic' | 'tabs') => ({
  layout,
  onChangeLayout: noop,
  workWidth: 'wide' as const,
  onChangeWorkWidth: noop,
  onToggleFocus: noop,
  onOpenShortcuts: noop,
});
const renderToolbar = (layout: 'classic' | 'tabs'): string =>
  renderToStaticMarkup(
    <I18nProvider initialLanguage="tr">
      <Toolbar
        canUndo={false}
        canRedo={false}
        onUndo={noop}
        onRedo={noop}
        onOpenNewScore={noop}
        mode="select"
        onChangeMode={noop}
        activeDuration="quarter"
        onChangeDuration={noop}
        activeDots={0}
        onToggleDot={noop}
        isRestSelected={false}
        onToggleRest={noop}
        workspace={workspace(layout)}
      />
    </I18nProvider>
  );

describe('M31: workspace', () => {
  it('WS1: Ctrl+Shift+F is the focus mode key and F1 opens the shortcut guide', () => {
    expect(mapKeyEvent({ code: 'KeyF', ctrlKey: true, shiftKey: true }, 'select')).toBe('toggle-focus-mode');
    expect(mapKeyEvent({ code: 'F1' }, 'input')).toBe('open-shortcuts');
  });

  it('WS2: a stored toolbar layout or work width that is not known falls back to classic and wide', () => {
    expect(parseToolbarLayout('tabs')).toBe('tabs');
    expect(parseToolbarLayout('nonsense')).toBe('classic');
    expect(parseToolbarLayout(null)).toBe('classic');
    expect(parseWorkWidth('a4')).toBe('a4');
    expect(parseWorkWidth('x')).toBe('wide');
    expect(parseWorkWidth(undefined)).toBe('wide');
  });

  it('WS3: the A4 work width limits a line to the printable width of the page and the wide one does not', () => {
    const score = createEmptyScore({ measures: 1 });
    expect(workWidthSpaces(score, 'wide')).toBeUndefined();
    const spaces = workWidthSpaces(score, 'a4');
    expect(spaces).toBeGreaterThan(80);
    expect(spaces).toBeLessThan(130);
  });

  it('WS4: the classic toolbar shows every group and the tabbed one shows a tab bar with one group at a time', () => {
    const classic = renderToolbar('classic');
    expect(classic).not.toContain('toolbar-tabs');
    expect(classic).toContain('btn-focus-mode');
    const tabs = renderToolbar('tabs');
    expect(tabs).toContain('data-testid="toolbar-tabs"');
    expect(tabs).toContain('toolbar-tab-notate');
    expect(tabs).toContain('btn-shortcuts');
    expect(tabs.length).toBeLessThan(classic.length);
  });

  it('WS5: every action of the key table has an English and a Turkish description for the shortcut guide', () => {
    const en = enMessages as Record<string, string>;
    const tr = trMessages as Record<string, string>;
    for (const key of allActionLabelKeys()) {
      expect(en[`shortcut.act.${key}`], `en ${key}`).toBeTruthy();
      expect(tr[`shortcut.act.${key}`], `tr ${key}`).toBeTruthy();
    }
    expect(actionLabelKey('set-duration: eighth')).toBe('set-duration.eighth');
    expect(actionLabelKey('nudge dx: +0.25')).toBe('nudge');
  });

  it('WS6: the guide finds what a key does for the chosen modifiers and mode', () => {
    const focus = entriesOfKey('KeyF', 'Ctrl+Shift', 'select');
    expect(focus.map((e) => e.action)).toEqual(['toggle-focus-mode']);
    expect(chordText(focus[0])).toBe('Ctrl+Shift+F');
    expect(entriesOfKey('KeyD', 'none', 'input').map((e) => e.action)).toContain('enter-pitch');
    expect(entriesOfKey('KeyD', 'none', 'select').map((e) => e.action)).not.toContain('enter-pitch');
  });

  it('WS7: the guide window draws the keyboard and the list, and draws nothing while closed', () => {
    const html = renderToStaticMarkup(
      <I18nProvider initialLanguage="tr">
        <ShortcutsModal isOpen onClose={noop} />
      </I18nProvider>
    );
    expect(html).toContain('modal-shortcuts');
    expect(html).toContain('keycap-KeyF');
    expect(html).toContain('Klavye kısayolları');
    expect(html).toContain('Ctrl+Shift+');
    const closed = renderToStaticMarkup(
      <I18nProvider initialLanguage="tr">
        <ShortcutsModal isOpen={false} onClose={noop} />
      </I18nProvider>
    );
    expect(closed).toBe('');
  });
});
