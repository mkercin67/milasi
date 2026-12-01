// SPDX-License-Identifier: GPL-3.0-or-later
// M11-4: the practice controls of the playback toolbar (speed, loop, count-in, metronome).
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { I18nProvider } from '../../src/ui/i18n';
import { DEFAULT_PRACTICE, PracticeControls, SPEED_OPTIONS } from '../../src/ui/toolbar/PracticePanel';
import { ToolbarPlayback } from '../../src/ui/toolbar/ToolbarPlayback';

const noop = () => undefined;
const controls = (practice = DEFAULT_PRACTICE, lang: 'tr' | 'en' = 'tr') =>
  renderToStaticMarkup(
    <I18nProvider initialLanguage={lang}>
      <PracticeControls practice={practice} onPracticeChange={noop} />
    </I18nProvider>
  );

describe('M11-4: practice controls', () => {
  it('PB46: the speed select offers 25 to 150 percent with 100 selected, and the three toggles are off', () => {
    const html = controls();
    expect(html).toContain('data-testid="select-speed"');
    for (const factor of SPEED_OPTIONS) expect(html).toContain(`${Math.round(factor * 100)}%`);
    expect(html).toContain('<option value="1" selected');
    expect(html.match(/aria-pressed="false"/g)).toHaveLength(3);
  });

  it('PB47: an active toggle is marked as pressed', () => {
    const html = controls({ speed: 0.5, loop: true, countIn: false, metronome: true });
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(2);
    expect(html).toContain('<option value="0.5" selected');
  });

  it('PB48: labels follow the language', () => {
    expect(controls(DEFAULT_PRACTICE, 'tr')).toContain('Metronom');
    expect(controls(DEFAULT_PRACTICE, 'tr')).toContain('Döngü');
    expect(controls(DEFAULT_PRACTICE, 'en')).toContain('Count-in');
    expect(controls(DEFAULT_PRACTICE, 'en')).toContain('Loop');
  });

  it('PB49: the playback toolbar shows the controls next to the transport buttons', () => {
    const html = renderToStaticMarkup(
      <I18nProvider initialLanguage="tr">
        <ToolbarPlayback practice={DEFAULT_PRACTICE} onPracticeChange={noop} handleButtonClick={() => noop} />
      </I18nProvider>
    );
    expect(html).toContain('data-testid="btn-play-pause"');
    expect(html).toContain('data-testid="toggle-loop"');
    expect(html).toContain('data-testid="toggle-count-in"');
    expect(html).toContain('data-testid="toggle-metronome"');
  });
});
