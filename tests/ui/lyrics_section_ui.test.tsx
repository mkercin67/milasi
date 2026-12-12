// SPDX-License-Identifier: GPL-3.0-or-later
// M32-6: the read-only lyrics section of the score information window.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ScoreInfoModal } from '../../src/ui/app/modals/ScoreInfoModal';
import type { LyricsVerseText } from '../../src/core/lyricsText';
import { I18nProvider } from '../../src/ui/i18n';

const dialog = (lang: 'tr' | 'en', lyricsText: LyricsVerseText[]) =>
  renderToStaticMarkup(
    <I18nProvider initialLanguage={lang}>
      <ScoreInfoModal
        isOpen
        onClose={() => undefined}
        title=""
        setTitle={() => undefined}
        subtitle=""
        setSubtitle={() => undefined}
        composer=""
        setComposer={() => undefined}
        arranger=""
        setArranger={() => undefined}
        beamGrouping="beat"
        setBeamGrouping={() => undefined}
        lyricsText={lyricsText}
        onSave={() => undefined}
      />
    </I18nProvider>
  );

describe('M32-6 score info lyrics section', () => {
  it('draws nothing when the score has no lyrics', () => {
    expect(dialog('tr', [])).not.toContain('data-testid="lyrics-section"');
  });

  it('shows each verse as its own block with the right text and a copy button', () => {
    const html = dialog('tr', [
      { verse: 1, lines: ['Bir varmış', 'iki yokmuş'] },
      { verse: 2, lines: ['Söz iki'] },
    ]);
    expect(html).toContain('data-testid="lyrics-section"');
    expect(html).toContain('data-testid="lyrics-verse-1"');
    expect(html).toContain('data-testid="lyrics-verse-2"');
    expect(html).toContain('Bir varmış');
    expect(html).toContain('iki yokmuş');
    expect(html).toContain('Söz iki');
    expect(html).toContain('data-testid="lyrics-verse-copy-1"');
    expect(html).toContain('Kopyala');
  });

  it('translates the section title and copy button', () => {
    const tr = dialog('tr', [{ verse: 1, lines: ['a'] }]);
    const en = dialog('en', [{ verse: 1, lines: ['a'] }]);
    expect(tr).toContain('Sözler');
    expect(en).toContain('Lyrics');
    expect(en).toContain('Copy');
  });
});
