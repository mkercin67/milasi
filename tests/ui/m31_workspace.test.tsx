// SPDX-License-Identifier: GPL-3.0-or-later
// M31: the workspace (focus mode keys, toolbar layout, work width, shortcut guide).
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createEmptyScore } from '../../src/core/factory';
import { Toolbar } from '../../src/ui/Toolbar';
import { ShortcutsModal } from '../../src/ui/app/modals/ShortcutsModal';
import { parsePanelSide, parsePanelWidth, parseToolbarLayout, parseWorkWidth, workWidthSpaces } from '../../src/ui/app/useWorkspace';
import { buildKeyboardSheetHtml } from '../../src/ui/keyboardSheet';
import { ScoreInfoModal } from '../../src/ui/app/modals/ScoreInfoModal';
import { ToolbarFileHistory } from '../../src/ui/toolbar/ToolbarFileHistory';
import { ToolbarModePalette } from '../../src/ui/toolbar/ToolbarModePalette';
import { ToolbarNotations } from '../../src/ui/toolbar/ToolbarNotations';
import { I18nProvider } from '../../src/ui/i18n';
import enMessages from '../../src/ui/i18n/locales/en.json';
import trMessages from '../../src/ui/i18n/locales/tr.json';
import { mapKeyEvent } from '../../src/ui/keymap';
import { actionLabelKey, allActionLabelKeys, chordText, entriesOfKey } from '../../src/ui/shortcutGuide';

const noop = (): void => undefined;
const workspace = (layout: 'classic' | 'tabs' | 'panel') => ({
  layout,
  onChangeLayout: noop,
  workWidth: 'wide' as const,
  onChangeWorkWidth: noop,
  onToggleFocus: noop,
  onOpenShortcuts: noop,
  panelWidth: 330,
  onChangePanelWidth: noop,
  panelSide: 'left' as const,
  onChangePanelSide: noop,
});
const renderToolbar = (layout: 'classic' | 'tabs' | 'panel'): string =>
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
    expect(parseToolbarLayout('panel')).toBe('panel');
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
    expect(html).toContain('shortcut-view-guide');
    const closed = renderToStaticMarkup(
      <I18nProvider initialLanguage="tr">
        <ShortcutsModal isOpen={false} onClose={noop} />
      </I18nProvider>
    );
    expect(closed).toBe('');
  });

  it('WS8: the side panel layout has no tab bar, keeps play and stop in the first row and opens playback options and settings on demand', () => {
    const panel = renderToolbar('panel');
    expect(panel).toContain('data-testid="toolbar-panel"');
    expect(panel).not.toContain('toolbar-tabs');
    expect(panel).not.toContain('toolbar-tab-');
    expect(panel).toContain('btn-new-score');
    expect(panel).toContain('btn-panel-play');
    expect(panel).toContain('btn-panel-row-settings');
    expect(panel).not.toContain('data-testid="panel-row-settings"');
    const tabs = renderToolbar('tabs');
    expect(tabs).toContain('toolbar-tab-notate');
    expect(tabs).toContain('toolbar-tab-enter');
    expect(tabs).toContain('toolbar-tab-file');
  });

  it('WS9: the side panel width is kept between 220 and 560 pixels and a stored side that is not known is the left one', () => {
    expect(parsePanelWidth('330')).toBe(330);
    expect(parsePanelWidth(100)).toBe(220);
    expect(parsePanelWidth(9000)).toBe(560);
    expect(parsePanelWidth('abc')).toBe(370);
    expect(parsePanelWidth(null)).toBe(370);
    expect(parsePanelSide('right')).toBe('right');
    expect(parsePanelSide('x')).toBe('left');
    expect(parsePanelSide(undefined)).toBe('left');
  });

  it('WS10: the notation buttons come in titled folding groups in the side panel (the first ones open) and as one flat row otherwise', () => {
    const draw = (grouped: boolean): string =>
      renderToStaticMarkup(
        <I18nProvider initialLanguage="tr">
          <ToolbarNotations grouped={grouped} handleButtonClick={() => noop} onSelectDynamic={noop} onToggleTie={noop} onCycleFermata={noop} />
        </I18nProvider>
      );
    const flat = draw(false);
    expect(flat).not.toContain('notation-group-');
    expect(flat).toContain('btn-dynamic-pp');
    const grouped = draw(true);
    expect(grouped).toContain('notation-group-dynamics');
    expect(grouped).toContain('notation-group-ornaments');
    expect(grouped).toContain('Dinamikler');
    expect(grouped).toContain('btn-dynamic-pp');
    expect(grouped).toMatch(/data-testid="notation-group-ornaments"[^>]*aria-expanded="false"|aria-expanded="false"[^>]*data-testid="notation-group-ornaments"/);
    expect(grouped).toMatch(/data-testid="notation-group-dynamics"[^>]*aria-expanded="true"|aria-expanded="true"[^>]*data-testid="notation-group-dynamics"/);
  });

  it('WS11: the mode palette can draw the modes or the note values alone (the side panel gives each its own section)', () => {
    const draw = (part: 'all' | 'mode' | 'duration'): string =>
      renderToStaticMarkup(
        <I18nProvider initialLanguage="tr">
          <ToolbarModePalette
            part={part}
            mode="select"
            onChangeMode={noop}
            activeDuration="quarter"
            onChangeDuration={noop}
            activeDots={0}
            onToggleDot={noop}
            onToggleTriplet={noop}
            isRestSelected={false}
            onToggleRest={noop}
            handleButtonClick={() => noop}
          />
        </I18nProvider>
      );
    const modes = draw('mode');
    expect(modes).toContain('data-mode-btn="select"');
    expect(modes).not.toContain('btn-triplet');
    const durations = draw('duration');
    expect(durations).toContain('btn-triplet');
    expect(durations).not.toContain('data-mode-btn');
    const all = draw('all');
    expect(all).toContain('data-mode-btn="select"');
    expect(all).toContain('btn-triplet');
  });

  it('WS12: the structure buttons come under headings in the side panel and as before otherwise', () => {
    const draw = (grouped: boolean): string =>
      renderToStaticMarkup(
        <I18nProvider initialLanguage="tr">
          <ToolbarFileHistory
            part="rest"
            grouped={grouped}
            onOpenNewScore={noop}
            canUndo={false}
            canRedo={false}
            onUndo={noop}
            onRedo={noop}
            mode="select"
            handleButtonClick={() => noop}
            onOpenParts={noop}
            onOpenBarline={noop}
            onToggleSystemBreak={noop}
            onInsertMeasure={noop}
          />
        </I18nProvider>
      );
    const flat = draw(false);
    expect(flat).not.toContain('data-panel-label');
    const grouped = draw(true);
    for (const id of ['piece', 'barlines', 'page', 'measures']) expect(grouped).toContain(`data-panel-label="${id}"`);
    expect(grouped).toContain('Çizgiler ve tekrarlar');
  });

  it('WS13: the score information window is in titled sections, the Turkish music section only with the Turkish tools', () => {
    const draw = (showTuning: boolean): string =>
      renderToStaticMarkup(
        <I18nProvider initialLanguage="tr">
          <ScoreInfoModal
            isOpen
            onClose={noop}
            title="A"
            setTitle={noop}
            subtitle=""
            setSubtitle={noop}
            composer=""
            setComposer={noop}
            arranger=""
            setArranger={noop}
            beamGrouping="beat"
            setBeamGrouping={noop}
            showTuning={showTuning}
            setTuningAeu={noop}
            setSignSetFolk={noop}
            setKomaReminder={noop}
            setMultiRests={noop}
            setNoteSpacing={noop}
            setTextFont={noop}
            onSave={noop}
          />
        </I18nProvider>
      );
    const plain = draw(false);
    expect(plain).toContain('data-testid="scoreinfo-section-piece"');
    expect(plain).toContain('data-testid="scoreinfo-section-layout"');
    expect(plain).not.toContain('scoreinfo-section-turkish');
    const turkish = draw(true);
    expect(turkish).toContain('data-testid="scoreinfo-section-turkish"');
    expect(turkish).toContain('data-testid="checkbox-koma-reminder"');
  });

  it('WS14: the file buttons are in a File menu (closed at first), with Save left on the bar', () => {
    const html = renderToStaticMarkup(
      <I18nProvider initialLanguage="tr">
        <ToolbarFileHistory
          part="start"
          onOpenNewScore={noop}
          onOpen={noop}
          onSave={noop}
          onSaveAs={noop}
          onPrint={noop}
          onOpenExport={noop}
          onOpenScoreInfo={noop}
          onOpenAbout={noop}
          canUndo={false}
          canRedo={false}
          onUndo={noop}
          onRedo={noop}
          mode="select"
          handleButtonClick={() => noop}
        />
      </I18nProvider>
    );
    expect(html).toContain('data-testid="btn-file-menu"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('Dosya');
    for (const id of ['btn-new-score', 'menu-open', 'menu-save-as', 'btn-print', 'btn-export', 'btn-score-info', 'btn-about']) {
      expect(html).toContain(`data-testid="${id}"`);
    }
    expect(html).toContain('data-testid="btn-save"');
    expect(html).toMatch(/data-testid="file-menu"[^>]*display:none/);
  });

  it('WS15: the printable keyboard sheet has both keyboards, the Ctrl list and all guide sections, in both languages', () => {
    for (const [lang, messages] of [['tr', trMessages], ['en', enMessages]] as const) {
      const translate = (key: string, params?: Record<string, string | number>): string => {
        let text = (messages as Record<string, string>)[key] ?? key;
        for (const [name, value] of Object.entries(params ?? {})) text = text.replace(`{${name}}`, String(value));
        return text;
      };
      const html = buildKeyboardSheetHtml(translate, lang);
      expect(html).toContain((messages as Record<string, string>)['sheet.title']);
      expect(html).toContain((messages as Record<string, string>)['mode.input']);
      expect(html).toContain((messages as Record<string, string>)['mode.select']);
      expect(html).toContain((messages as Record<string, string>)['sheet.ctrlTitle']);
      expect((html.match(/class="sec"/g) ?? []).length).toBe(8);
      expect(html).not.toMatch(/guide\.s\d|shortcut\.act\./);
      expect(html).toContain('class="key on"');
    }
  });
});
