// SPDX-License-Identifier: GPL-3.0-or-later
// M24: the sound button of a drum part in the mixer names its drum sound, and the list offers drum sounds. See docs/design/m24-percussion.md.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { autoProgram } from '../../src/core/partSound';
import { I18nProvider } from '../../src/ui/i18n';
import { SoundPicker } from '../../src/ui/toolbar/MixerPanel';

interface Opts {
  sound?: number;
  autoSound?: number;
  drumKey?: number;
  percussion?: boolean;
  withDrums?: boolean;
  open?: boolean;
}
const picker = (lang: 'tr' | 'en', o: Opts) =>
  renderToStaticMarkup(
    <I18nProvider initialLanguage={lang}>
      <SoundPicker
        partId="p1"
        sound={o.sound}
        autoSound={o.autoSound}
        drumKey={o.drumKey}
        percussion={o.percussion}
        onChange={() => undefined}
        onDrumChange={o.withDrums === false ? undefined : () => undefined}
        initialOpen={o.open ?? false}
      />
    </I18nProvider>
  );
const options = (html: string): number => (html.match(/data-testid="mixer-sound-option-p1-/g) ?? []).length;

describe('M24: drum sounds in the mixer', () => {
  it('MD1: a drum part names its drum sound on the button, in both languages', () => {
    expect(picker('en', { drumKey: 54 })).toContain('>Drum: Tambourine</button>');
    expect(picker('tr', { drumKey: 54 })).toContain('>Davul: Tambourine</button>');
  });

  it('MD2: a part without a known automatic sound says just "Automatic", not "Automatic ()"', () => {
    expect(picker('en', {})).toContain('>Automatic</button>');
    expect(picker('tr', {})).toContain('>Otomatik</button>');
    expect(picker('en', { autoSound: 104 })).toContain('>Automatic (Sitar)</button>');
  });

  it('MD3: the open list of a percussion part has the Turkish instruments, the drum kit and the 128 sounds, and marks the drum in use', () => {
    const html = picker('en', { drumKey: 54, percussion: true, open: true });
    expect(options(html)).toBe(1 + 7 + 128 + 47);
    expect(html).toContain('data-testid="mixer-sound-option-p1-k54-tef"');
    expect(html).toMatch(/aria-selected="true"[^>]*data-testid="mixer-sound-option-p1-k54"/);
    expect(html).not.toMatch(/aria-selected="true"[^>]*data-testid="mixer-sound-option-p1-auto"/);
    // the Turkish entry with the same key (Tef is key 54) is marked too: it is the sound already in use
    expect(html).toMatch(/aria-selected="true"[^>]*data-testid="mixer-sound-option-p1-k54-tef"/);
  });

  it('MD4: a part that is not percussion keeps the plain list; without a drum handler there are no drum entries at all', () => {
    expect(options(picker('en', { autoSound: 0, open: true }))).toBe(129);
    expect(options(picker('en', { percussion: true, withDrums: false, open: true }))).toBe(129);
  });

  it('MD5: a timpani part has "Timpani" as its automatic sound', () => {
    expect(autoProgram({ instrument: 'timpani', name: 'Bendir' })).toBe(47);
  });
});
