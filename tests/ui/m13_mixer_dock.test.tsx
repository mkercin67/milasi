// SPDX-License-Identifier: GPL-3.0-or-later
// M13-3c-4: the strips of the mixer panel: pan, meters, metronome, master.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { setPartVolume, EMPTY_MIXER } from '../../src/playback/mixer';
import type { MeterLevels } from '../../src/playback/meters';
import { I18nProvider } from '../../src/ui/i18n';
import { MixerButton, MixerDock, type MixerDockProps, type MixerPart } from '../../src/ui/toolbar/MixerPanel';

const parts: MixerPart[] = [
  { id: 'p1', name: 'Bağlama', autoSound: 104, pan: -0.5 },
  { id: 'p2', name: 'Piyano', autoSound: 0 },
];
const noop = (): void => undefined;
const levels: MeterLevels = { parts: new Map([['p1', 0.5]]), master: 0.5 };

const render = (lang: 'tr' | 'en', extra: Partial<MixerDockProps> = {}): string =>
  renderToStaticMarkup(
    <I18nProvider initialLanguage={lang}>
      <MixerDock open parts={parts} mixer={EMPTY_MIXER} onMixerChange={noop} {...extra} />
    </I18nProvider>
  );
const attr = (html: string, testId: string, name: string): string | undefined => {
  const tag = html.match(new RegExp(`<[^>]*data-testid="${testId}"[^>]*>`))?.[0];
  return tag?.match(new RegExp(` ${name}="([^"]*)"`))?.[1];
};

describe('M13-3c-4 mixer panel with strips', () => {
  it('MD1: nothing is drawn while closed; the toolbar button shows the state', () => {
    expect(render('en', { open: false })).toBe('');
    const button = (open: boolean): string =>
      renderToStaticMarkup(
        <I18nProvider initialLanguage="en">
          <MixerButton open={open} onToggle={noop} />
        </I18nProvider>
      );
    expect(button(false)).toContain('aria-expanded="false"');
    expect(button(true)).toContain('aria-expanded="true"');
    expect(button(true)).toContain('data-testid="btn-mixer"');
  });

  it('MD2: the pan sliders are drawn only with a handler, show the pan of the part (-100 to 100, 0 for the centre) and have a meter and a fader beside them', () => {
    expect(render('en')).not.toContain('mixer-pan-');
    const html = render('en', { onPartPanChange: noop });
    expect(attr(html, 'mixer-pan-p1', 'value')).toBe('-50');
    expect(attr(html, 'mixer-pan-p2', 'value')).toBe('0');
    expect(attr(html, 'mixer-pan-p1', 'min')).toBe('-100');
    for (const id of ['p1', 'p2']) {
      expect(html).toContain(`data-testid="mixer-meter-${id}"`);
      expect(html).toContain(`data-testid="mixer-volume-${id}"`);
    }
  });

  it('MD3: a meter shows the level of its part, and zero without levels; the fader shows the volume of the part', () => {
    const live = render('en', { levels });
    expect(attr(live, 'mixer-meter-p1', 'aria-valuenow')).toBe('50');
    expect(attr(live, 'mixer-meter-p2', 'aria-valuenow')).toBe('0');
    expect(attr(render('en'), 'mixer-meter-p1', 'aria-valuenow')).toBe('0');
    const quiet = render('en', { mixer: setPartVolume(EMPTY_MIXER, 'p2', 0.3) });
    expect(attr(quiet, 'mixer-volume-p2', 'value')).toBe('30');
    expect(attr(quiet, 'mixer-volume-p1', 'value')).toBe('100');
  });

  it('MD4: the metronome strip has a switch that follows its state and a volume; without the prop there is no strip', () => {
    expect(render('en')).not.toContain('mixer-metronome');
    const on = render('en', { metronome: { on: true, level: 0.4, onToggle: noop, onLevelChange: noop } });
    expect(attr(on, 'mixer-metronome-toggle', 'aria-pressed')).toBe('true');
    expect(attr(on, 'mixer-metronome-volume', 'value')).toBe('40');
    const off = render('en', { metronome: { on: false, level: 1, onToggle: noop, onLevelChange: noop } });
    expect(attr(off, 'mixer-metronome-toggle', 'aria-pressed')).toBe('false');
  });

  it('MD5: the master strip shows the volume, the mute and a meter of the mix that is zero when muted and scaled by the volume', () => {
    expect(render('en')).not.toContain('mixer-master');
    const master = (volume: number, muted: boolean): MixerDockProps['master'] => ({ volume, muted, onVolumeChange: noop, onToggleMute: noop });
    const html = render('en', { levels, master: master(0.5, false) });
    expect(attr(html, 'mixer-master-volume', 'value')).toBe('50');
    expect(attr(html, 'mixer-master-meter', 'aria-valuenow')).toBe('25');
    expect(attr(html, 'mixer-master-mute', 'aria-pressed')).toBe('false');
    const muted = render('en', { levels, master: master(0.5, true) });
    expect(attr(muted, 'mixer-master-meter', 'aria-valuenow')).toBe('0');
    expect(attr(muted, 'mixer-master-mute', 'aria-pressed')).toBe('true');
  });

  it('MD6: the close button is drawn only with a handler; the new labels are translated', () => {
    expect(render('en')).not.toContain('mixer-close');
    expect(render('en', { onClose: noop })).toContain('data-testid="mixer-close"');
    const tr = render('tr', { onPartPanChange: noop, metronome: { on: false, level: 1, onToggle: noop, onLevelChange: noop }, master: { volume: 1, muted: false, onVolumeChange: noop, onToggleMute: noop } });
    expect(tr).toContain('Metronom');
    expect(tr).toContain('Ana ses');
    expect(tr).toContain('Pan (çift tık: orta)');
    expect(render('en', { master: { volume: 1, muted: false, onVolumeChange: noop, onToggleMute: noop } })).toContain('Master');
  });

  it('MD7: the metronome and master strips name their sound when they are told to, and keep an empty box otherwise', () => {
    const metronome = (soundLabel?: string): MixerDockProps['metronome'] => ({ on: false, level: 1, onToggle: noop, onLevelChange: noop, soundLabel });
    const master = (soundLabel?: string): MixerDockProps['master'] => ({ volume: 1, muted: false, onVolumeChange: noop, onToggleMute: noop, soundLabel });
    const named = render('en', { metronome: metronome('Wood block'), master: master('MuseScore General') });
    expect(named).toContain('data-testid="mixer-metronome-sound"');
    expect(named).toContain('>Wood block</div>');
    expect(named).toContain('data-testid="mixer-master-sound"');
    expect(named).toContain('>MuseScore General</div>');
    const plain = render('en', { metronome: metronome(), master: master() });
    expect(plain).not.toContain('mixer-metronome-sound');
    expect(plain).not.toContain('mixer-master-sound');
    expect(plain).toContain('mx-spacer');
  });
});
