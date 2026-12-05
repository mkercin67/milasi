// SPDX-License-Identifier: GPL-3.0-or-later
// M15-2: the koma tools: commands, the setting (off by default), the toolbar buttons, the keys and the note labels.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createEmptyScore, createNote, createPitch } from '../../src/core/factory';
import type { NoteEvent, Score } from '../../src/core/model';
import { noteLabel } from '../../src/layout/noteLabels';
import { I18nProvider, useI18n } from '../../src/ui/i18n';
import { getCompleteKeyTable, mapKeyEvent } from '../../src/ui/keymap';
import { ToolbarNotations } from '../../src/ui/toolbar/ToolbarNotations';
import { ToolbarSettings } from '../../src/ui/toolbar/ToolbarSettings';
import { alterToKoma, komaToAlter, stepAlter } from '../../src/turkish/koma';
import { setPitchAlter, stepPitchAlter } from '../../src/turkish/komaCommands';

function oneNote(alter = 0): { score: Score; id: string } {
  const score = createEmptyScore({ numMeasures: 1 } as never);
  const ev = createNote({ pitches: [createPitch('E', 5, alter)], baseType: 'quarter' });
  score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = [ev];
  return { score, id: ev.id };
}

const alterOf = (score: Score): number => (score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events[0] as NoteEvent).pitches[0].alter;

describe('M15-2 koma commands', () => {
  it('KT1: setPitchAlter gives the exact value of a sign and leaves the old score unchanged', () => {
    const { score, id } = oneNote();
    const next = setPitchAlter(id, komaToAlter(5)).apply(score);
    expect(alterOf(next)).toBe(komaToAlter(5));
    expect(alterOf(score)).toBe(0);
  });

  it('KT2: stepping up from natural passes the koma signs and the sharp in the order of their size, and stops at the double sharp', () => {
    let alter = 0;
    const seen: Array<number | undefined> = [];
    for (let i = 0; i < 7; i++) {
      alter = stepAlter(alter, 1);
      seen.push(alterToKoma(alter) ?? (Number.isInteger(alter) ? alter * 100 : undefined));
    }
    expect(seen).toEqual([1, 4, 100, 5, 8, 200, 200]);
  });

  it('KT3: stepPitchAlter moves one note one sign down from natural to the koma flat', () => {
    const { score, id } = oneNote();
    expect(alterOf(stepPitchAlter(id, -1).apply(score))).toBe(komaToAlter(-1));
    expect(alterOf(stepPitchAlter(id, 1).apply(stepPitchAlter(id, -1).apply(score)))).toBe(0);
  });
});

describe('M15-2 setting and toolbar', () => {
  it('KT4: the Turkish music tools are off by default', () => {
    const Probe = () => <span>{useI18n().turkishTools ? 'on' : 'off'}</span>;
    expect(renderToStaticMarkup(<I18nProvider><Probe /></I18nProvider>)).toContain('off');
  });

  it('KT5: the settings show the switch, unchecked', () => {
    const html = renderToStaticMarkup(
      <I18nProvider initialLanguage="tr">
        <ToolbarSettings />
      </I18nProvider>
    );
    expect(html).toContain('data-testid="turkish-tools-toggle"');
    expect(html).not.toMatch(/data-testid="turkish-tools-toggle"[^>]*checked/);
    expect(html).toContain('Türk müziği araçları');
  });

  it('KT6: the eight koma buttons show only when the editor hands over the koma action', () => {
    const render = (withKoma: boolean) =>
      renderToStaticMarkup(
        <I18nProvider initialLanguage="tr">
          <ToolbarNotations handleButtonClick={(cb) => () => cb()} onApplyKoma={withKoma ? () => undefined : undefined} />
        </I18nProvider>
      );
    expect(render(false)).not.toContain('koma-toolbar');
    const on = render(true);
    for (const k of [-8, -5, -4, -1, 1, 4, 5, 8]) expect(on).toContain(`data-testid="btn-koma-${k}"`);
    expect(on).toContain('Büyük mücenneb bemol (8 koma)');
  });
});

describe('M15-2 keys and labels', () => {
  it('KT7: Ctrl+Shift+Up and Down step the koma signs; Ctrl+Up still moves an octave; the key table lists both', () => {
    expect(mapKeyEvent({ code: 'ArrowUp', ctrlKey: true, shiftKey: true }, 'select')).toBe('koma-up');
    expect(mapKeyEvent({ code: 'ArrowDown', ctrlKey: true, shiftKey: true }, 'input')).toBe('koma-down');
    expect(mapKeyEvent({ code: 'ArrowUp', ctrlKey: true }, 'select')).toBe('transpose-octave-up');
    const actions = getCompleteKeyTable().map((e) => e.action);
    expect(actions).toContain('koma-up');
    expect(actions).toContain('koma-down');
  });

  it('KT8: a note label shows the koma count after the name', () => {
    expect(noteLabel([createPitch('E', 5, komaToAlter(4))], 'solfege')).toBe('Mi+4');
    expect(noteLabel([createPitch('B', 4, komaToAlter(-1))], 'letter')).toBe('B-1');
    expect(noteLabel([createPitch('F', 4, 1)], 'solfege')).toBe('Fa♯');
  });
});
