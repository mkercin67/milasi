// SPDX-License-Identifier: GPL-3.0-or-later
// M9b-6: what the user sees of a transposing instrument: the parts dialog, the key dialog and the entry preview sound.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { addPart } from '../../src/core/ensembleCommands';
import { createEmptyScore, createPitch } from '../../src/core/factory';
import { staffSoundingOffset } from '../../src/core/transposition';
import { FakeEngine } from '../../src/playback/fakeEngine';
import { PreviewPlayer } from '../../src/playback/preview';
import { KeySigModal } from '../../src/ui/app/modals/KeySigModal';
import { PartsModal } from '../../src/ui/app/modals/PartsModal';
import { I18nProvider } from '../../src/ui/i18n';

const score = () => addPart('flute').apply(addPart('tenorSax').apply(addPart('clarinetBb').apply(createEmptyScore({ numMeasures: 1 }))));

const parts = (lang: 'tr' | 'en') =>
  renderToStaticMarkup(
    <I18nProvider initialLanguage={lang}>
      <PartsModal isOpen onClose={() => undefined} score={score()} onCommand={() => undefined} />
    </I18nProvider>
  );
const keyDialog = (hasTransposing: boolean, lang: 'tr' | 'en' = 'tr') =>
  renderToStaticMarkup(
    <I18nProvider initialLanguage={lang}>
      <KeySigModal
        isOpen
        onClose={() => undefined}
        keySigInput={0}
        setKeySigInput={() => undefined}
        keySigScope="score"
        setKeySigScope={() => undefined}
        onApply={() => undefined}
        hasTransposing={hasTransposing}
      />
    </I18nProvider>
  );

describe('M9b-6: transposition in the interface', () => {
  it('TU1: the parts dialog tells how far a transposing part sounds from its written pitch, in both languages', () => {
    const tr = parts('tr');
    expect(tr).toContain('data-testid="part-transposition-1"');
    expect(tr).toContain('Yazıldığından 2 yarım ses aşağıda duyulur');
    expect(tr).toContain('Yazıldığından 14 yarım ses aşağıda duyulur');
    expect(tr).not.toContain('data-testid="part-transposition-0"');
    expect(tr).not.toContain('data-testid="part-transposition-3"');
    expect(parts('en')).toContain('Sounds 2 semitones lower than written');
  });

  it('TU2: the key dialog says the chosen key is the concert key only when a part transposes', () => {
    expect(keyDialog(true)).toContain('data-testid="keysig-concert-hint"');
    expect(keyDialog(true)).toContain('konser (sesli) tonalitedir');
    expect(keyDialog(true, 'en')).toContain('concert (sounding) key');
    expect(keyDialog(false)).not.toContain('keysig-concert-hint');
  });

  it('TU3: the entry preview sounds at the staff pitch: a written C5 previews as B-flat4 on the clarinet staff', async () => {
    const s = score();
    const engine = new FakeEngine();
    const preview = new PreviewPlayer(engine);
    preview.enabled = true;
    preview.soundingOffset = () => staffSoundingOffset(s, s.parts[1].staves[0].id);
    preview.previewPitches([createPitch('C', 5, 0)]);
    await new Promise((r) => setTimeout(r, 20));
    expect(engine.logs.map((l) => l.note.midi)).toEqual([70]);
    expect(staffSoundingOffset(s, 'nope')).toBe(0);
  });
});
