// SPDX-License-Identifier: GPL-3.0-or-later
// M13-3b-3: the sound list of a part in the mixer.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EMPTY_MIXER } from '../../src/playback/mixer';
import { I18nProvider } from '../../src/ui/i18n';
import { MixerPanel, type MixerPart } from '../../src/ui/toolbar/MixerPanel';

const parts: MixerPart[] = [
  { id: 'p1', name: 'Bağlama', autoSound: 104 },
  { id: 'p2', name: 'Gitar', autoSound: 24, sound: 105 },
];

const render = (lang: 'tr' | 'en', withSound = true) =>
  renderToStaticMarkup(
    <I18nProvider initialLanguage={lang}>
      <MixerPanel parts={parts} mixer={EMPTY_MIXER} onMixerChange={() => undefined} onPartSoundChange={withSound ? () => undefined : undefined} defaultOpen />
    </I18nProvider>
  );

describe('M13-3b-3 sound list in the mixer', () => {
  it('MS1: every part has a sound list with the automatic choice named and the 128 sounds', () => {
    const html = render('en');
    for (const id of ['p1', 'p2']) {
      expect(html).toContain(`data-testid="mixer-sound-${id}"`);
    }
    expect(html).toContain('Automatic (Sitar)');
    expect(html).toContain('Automatic (Acoustic Guitar (nylon))');
    expect(html.match(/<option value="\d+"/g)).toHaveLength(256);
    expect(html).toContain('<option value="73">Flute</option>');
  });

  it('MS2: the chosen sound of a part is the selected entry; a part without a choice shows the automatic one', () => {
    const html = render('en');
    expect(html).toContain('<option value="105" selected="">Banjo</option>');
    expect(html).not.toContain('<option value="104" selected="">');
    expect(html).toContain('<option value="" selected="">Automatic (Sitar)</option>');
  });

  it('MS3: the labels are translated, and without a handler there are no sound lists', () => {
    expect(render('tr')).toContain('Otomatik (Sitar)');
    expect(render('en', false)).not.toContain('mixer-sound-');
  });
});
