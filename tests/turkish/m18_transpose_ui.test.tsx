// SPDX-License-Identifier: GPL-3.0-or-later
// M18: the transpose dialog. A transposition that cannot be written is explained and the button is disabled.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createEmptyScore, createNote, createPitch } from '../../src/core/factory';
import type { Score } from '../../src/core/model';
import { INTERVAL_PRESETS } from '../../src/core/transposeScore';
import { komaToAlter } from '../../src/turkish/koma';
import { TransposeModal } from '../../src/ui/app/modals/TransposeModal';
import { I18nProvider } from '../../src/ui/i18n';

const render = (score: Score, isOpen = true, lang: 'tr' | 'en' = 'tr'): string =>
  renderToStaticMarkup(
    <I18nProvider initialLanguage={lang}>
      <TransposeModal isOpen={isOpen} onClose={() => undefined} score={score} onApply={() => undefined} />
    </I18nProvider>
  );

function scoreWith(step: 'B' | 'C', octave: number, alter: number): Score {
  const score = structuredClone(createEmptyScore({ measures: 1 }));
  score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = [createNote({ pitches: [createPitch(step, octave, alter)], baseType: 'quarter' })];
  return score;
}

describe('M18: transpose dialog', () => {
  it('TU1: closed it draws nothing; open it lists every interval and the apply button works for a plain score', () => {
    expect(render(scoreWith('C', 4, 0), false)).toBe('');
    const html = render(scoreWith('C', 4, 0));
    expect(html).toContain('Eseri aktar');
    expect((html.match(/<option/g) ?? []).length).toBe(INTERVAL_PRESETS.length);
    expect(html).not.toContain('transpose-problem-');
    expect(html).not.toMatch(/data-testid="btn-apply-transpose"[^>]*disabled/);
    expect(render(scoreWith('C', 4, 0), true, 'en')).toContain('Transpose the score');
  });

  it('TU2: a result with no sign shows the problem and disables the button (B with 4 komas flat up a major second)', () => {
    const html = render(scoreWith('B', 4, komaToAlter(-4)));
    expect(html).toContain('transpose-problem-no-sign');
    expect(html).toMatch(/disabled/);
  });

  it('TU3: notes that would leave the piano range show the problem', () => {
    expect(render(scoreWith('C', 8, 0))).toContain('transpose-problem-out-of-range');
  });
});
