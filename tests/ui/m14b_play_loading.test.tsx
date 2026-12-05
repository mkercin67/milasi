// SPDX-License-Identifier: GPL-3.0-or-later
// M14b-2: the play button shows that the sounds are loading, with the progress.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { I18nProvider } from '../../src/ui/i18n';
import { ToolbarPlayback, type ToolbarPlaybackProps } from '../../src/ui/toolbar/ToolbarPlayback';

const play = (props: Partial<ToolbarPlaybackProps>, lang: 'tr' | 'en' = 'tr') =>
  renderToStaticMarkup(
    <I18nProvider initialLanguage={lang}>
      <ToolbarPlayback handleButtonClick={(cb) => () => cb()} {...props} />
    </I18nProvider>
  );

describe('M14b-2: play button while the sounds load', () => {
  it('PL1: loading with a known progress shows the percent and a bar of that width', () => {
    const html = play({ soundLoading: { progress: 0.42 } });
    expect(html).toContain('⏳ Sesler yükleniyor: %42');
    expect(html).toMatch(/data-testid="play-loading-bar"[^>]*width:42%/);
    expect(play({ soundLoading: { progress: 0.42 } }, 'en')).toContain('Loading sounds: 42 %');
  });

  it('PL2: loading with no known progress says loading and shows a faint full bar', () => {
    const html = play({ soundLoading: {} });
    expect(html).toContain('⏳ Sesler yükleniyor...');
    expect(html).toMatch(/data-testid="play-loading-bar"[^>]*width:100%/);
  });

  it('PL3: not loading, or playing, the button is the usual one', () => {
    expect(play({})).toContain('▶ Çal');
    expect(play({})).not.toContain('play-loading-bar');
    const playing = play({ isPlaying: true, soundLoading: { progress: 0.5 } });
    expect(playing).toContain('⏸');
    expect(playing).not.toContain('play-loading-bar');
  });
});
