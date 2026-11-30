// SPDX-License-Identifier: GPL-3.0-or-later
// M10-3: the dialogs and buttons of text marks, rehearsal marks and bowing.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { TextMark } from '../../src/core/model';
import { applyTextMarkForm, COMMON_TEXT_EXPRESSIONS, nextRehearsalSuggestion } from '../../src/core/textMarks';
import { RehearsalModal } from '../../src/ui/app/modals/RehearsalModal';
import { TextMarkModal } from '../../src/ui/app/modals/TextMarkModal';
import { I18nProvider } from '../../src/ui/i18n';
import { ToolbarNotations } from '../../src/ui/toolbar/ToolbarNotations';

const noop = () => undefined;
const mark = (text: string, extra: Partial<TextMark> = {}): TextMark => ({ text, style: 'expression', placement: 'above', ...extra });

const textDialog = (marks: TextMark[], editIndex: number | null, lang: 'tr' | 'en' = 'tr') =>
  renderToStaticMarkup(
    <I18nProvider initialLanguage={lang}>
      <TextMarkModal
        isOpen
        onClose={noop}
        marks={marks}
        editIndex={editIndex}
        text=""
        setText={noop}
        style="expression"
        setStyle={noop}
        placement="above"
        setPlacement={noop}
        onPickExpression={noop}
        onSubmitForm={noop}
        onEditMark={noop}
        onRemoveMark={noop}
        onApply={noop}
      />
    </I18nProvider>
  );
const rehearsalDialog = (hasMark: boolean, lang: 'tr' | 'en' = 'tr') =>
  renderToStaticMarkup(
    <I18nProvider initialLanguage={lang}>
      <RehearsalModal isOpen onClose={noop} measureNumber={17} text="A" setText={noop} hasMark={hasMark} onApply={noop} onRemove={noop} />
    </I18nProvider>
  );
const toolbar = (props: Partial<React.ComponentProps<typeof ToolbarNotations>>, lang: 'tr' | 'en' = 'tr') =>
  renderToStaticMarkup(
    <I18nProvider initialLanguage={lang}>
      <ToolbarNotations handleButtonClick={(cb) => () => cb()} {...props} />
    </I18nProvider>
  );

describe('M10-3: text marks, rehearsal marks and bowing in the interface', () => {
  it('TX1: the next rehearsal mark follows the last one: letters, Z to AA, numbers, A when there is none or a name', () => {
    expect(nextRehearsalSuggestion([{}, {}])).toBe('A');
    expect(nextRehearsalSuggestion([{ rehearsal: 'A' }, {}, { rehearsal: 'B' }, {}])).toBe('C');
    expect(nextRehearsalSuggestion([{ rehearsal: 'Z' }])).toBe('AA');
    expect(nextRehearsalSuggestion([{ rehearsal: '7' }])).toBe('8');
    expect(nextRehearsalSuggestion([{ rehearsal: 'Giriş' }])).toBe('A');
  });

  it('TX2: the text form adds, replaces and stops at four marks; an empty form changes nothing', () => {
    const form = { text: ' dolce ', style: 'expression' as const, placement: 'above' as const };
    expect(applyTextMarkForm([], null, form)).toEqual([mark('dolce')]);
    expect(applyTextMarkForm([mark('a'), mark('b')], 1, { ...form, text: 'rit.', placement: 'below' })).toEqual([mark('a'), mark('rit.', { placement: 'below' })]);
    const four = [mark('a'), mark('b'), mark('c'), mark('d')];
    expect(applyTextMarkForm(four, null, form)).toEqual(four);
    expect(applyTextMarkForm(four, 3, form)[3].text).toBe('dolce');
    expect(applyTextMarkForm([mark('a')], null, { ...form, text: '   ' })).toEqual([mark('a')]);
    expect(COMMON_TEXT_EXPRESSIONS.map((e) => e.text)).toContain('poco a poco cresc.');
    expect(COMMON_TEXT_EXPRESSIONS.find((e) => e.text === 'pizz.')?.style).toBe('technique');
  });

  it('TX3: the text dialog lists the marks with edit and remove buttons, the common expressions and the form, in both languages', () => {
    const tr = textDialog([mark('dolce'), mark('pizz.', { style: 'technique', placement: 'below' })], 1);
    expect(tr).toContain('data-testid="modal-text-mark"');
    expect(tr).toContain('data-testid="btn-edit-text-mark-1"');
    expect(tr).toContain('data-testid="btn-remove-text-mark-0"');
    expect(tr).toContain('data-testid="btn-expression-poco a poco cresc."');
    expect(tr).toContain('Notaya metin');
    expect(tr).toContain('Güncelle');
    expect(tr).toContain('Altta');
    const en = textDialog([], null, 'en');
    expect(en).toContain('Text on the note');
    expect(en).toContain('Add');
    expect(en).not.toContain('text-mark-list');
    expect(textDialog([mark('a'), mark('b'), mark('c'), mark('d')], null)).toContain('en çok 4 metin');
  });

  it('TX4: the rehearsal dialog offers Remove only when the measure has a mark and names the measure', () => {
    const withMark = rehearsalDialog(true);
    expect(withMark).toContain('data-testid="btn-remove-rehearsal"');
    expect(withMark).toContain('ölçü 17');
    expect(rehearsalDialog(false)).not.toContain('btn-remove-rehearsal');
    expect(rehearsalDialog(false, 'en')).toContain('Rehearsal mark (measure 17)');
  });

  it('TX5: the toolbar has the Text, Rehearsal and bow buttons; Text is disabled without a selection; the active bow is pressed', () => {
    const base = { onOpenTextMark: noop, onOpenRehearsal: noop, onToggleBowing: noop };
    const none = toolbar({ ...base, canOpenTextMark: false });
    expect(none).toMatch(/data-testid="btn-text-mark"[^>]*disabled/);
    expect(none).toContain('Prova işareti');
    expect(none).toContain('Yay aşağı');
    expect(none).toContain('Yay yukarı');
    const bowed = toolbar({ ...base, activeBowing: 'up', hasTextMarks: true, hasRehearsal: true });
    expect(bowed).toMatch(/data-testid="btn-bowing-up"[^>]*aria-pressed="true"/);
    expect(bowed).toMatch(/data-testid="btn-bowing-down"[^>]*aria-pressed="false"/);
    expect(bowed).toMatch(/data-testid="btn-text-mark"[^>]*aria-pressed="true"/);
    expect(toolbar(base, 'en')).toContain('Down-bow');
    expect(toolbar({})).not.toContain('btn-text-mark');
  });
});
