// SPDX-License-Identifier: GPL-3.0-or-later
// M13-3b-3 and M13-3c-6: the sound button of a part in the mixer and its search window.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EMPTY_MIXER } from '../../src/playback/mixer';
import { I18nProvider } from '../../src/ui/i18n';
import { MixerDock, SoundPicker, type MixerPart } from '../../src/ui/toolbar/MixerPanel';

const parts: MixerPart[] = [
  { id: 'p1', name: 'Bağlama', autoSound: 104 },
  { id: 'p2', name: 'Gitar', autoSound: 24, sound: 105 },
];

const render = (lang: 'tr' | 'en', withSound = true) =>
  renderToStaticMarkup(
    <I18nProvider initialLanguage={lang}>
      <MixerDock parts={parts} mixer={EMPTY_MIXER} onMixerChange={() => undefined} onPartSoundChange={withSound ? () => undefined : undefined} open />
    </I18nProvider>
  );

const picker = (lang: 'tr' | 'en', sound: number | undefined, open: boolean) =>
  renderToStaticMarkup(
    <I18nProvider initialLanguage={lang}>
      <SoundPicker partId="p1" sound={sound} autoSound={104} onChange={() => undefined} initialOpen={open} />
    </I18nProvider>
  );

describe('M13-3b-3 sound button in the mixer', () => {
  it('MS1: every part has a sound button that names its sound: the automatic one as "Automatic (name)", a chosen one by its name', () => {
    const html = render('en');
    for (const id of ['p1', 'p2']) expect(html).toContain(`data-testid="mixer-sound-${id}"`);
    expect(html).toContain('>Automatic (Sitar)</button>');
    expect(html).toContain('>Banjo</button>');
    expect(html).not.toContain('Automatic (Acoustic Guitar');
  });

  it('MS2: the list is closed until the button is pressed; open, it holds "automatic" and the 128 sounds and marks the chosen one', () => {
    expect(picker('en', undefined, false)).not.toContain('mixer-sound-popup');
    const html = picker('en', 105, true);
    expect(html).toContain('data-testid="mixer-sound-popup-p1"');
    expect(html.match(/data-testid="mixer-sound-option-p1-/g)).toHaveLength(129);
    expect(html).toContain('data-testid="mixer-sound-option-p1-auto"');
    expect(html).toMatch(/aria-selected="true"[^>]*data-testid="mixer-sound-option-p1-105"/);
    expect(html).not.toMatch(/aria-selected="true"[^>]*data-testid="mixer-sound-option-p1-104"/);
    expect(picker('en', undefined, true)).toMatch(/aria-selected="true"[^>]*data-testid="mixer-sound-option-p1-auto"/);
  });

  it('MS3: the labels are translated, and without a handler there are no sound buttons', () => {
    expect(render('tr')).toContain('>Otomatik (Sitar)</button>');
    expect(render('en', false)).not.toContain('mixer-sound-');
  });

  it('MS4: the open list has a search box with a translated hint', () => {
    expect(picker('en', undefined, true)).toContain('placeholder="Search a sound (flute, piano, ...)"');
    expect(picker('tr', undefined, true)).toContain('placeholder="Ses ara (flüt, piyano, ...)"');
    expect(picker('en', undefined, true)).toContain('data-testid="mixer-sound-search-p1"');
  });
});
