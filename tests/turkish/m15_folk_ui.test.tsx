// SPDX-License-Identifier: GPL-3.0-or-later
// M15-7c: the folk sign set in the interface: the choice in the score information dialog, the koma buttons, the folk
// key signature and the sign steps.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createEmptyScore, createNote, createPitch } from '../../src/core/factory';
import { setScoreSignSet } from '../../src/core/structureCommands';
import { komaToAlter } from '../../src/turkish/koma';
import { stepPitchAlter } from '../../src/turkish/komaCommands';
import { FOLK_KEYS, MAKAM_KEYS, makamIdFor } from '../../src/turkish/makamKeys';
import { KeySigModal } from '../../src/ui/app/modals/KeySigModal';
import { ScoreInfoModal } from '../../src/ui/app/modals/ScoreInfoModal';
import { I18nProvider } from '../../src/ui/i18n';
import { ToolbarKoma } from '../../src/ui/toolbar/ToolbarKoma';

const info = (props: { showTuning?: boolean; signSetFolk?: boolean }, lang: 'tr' | 'en' = 'tr'): string =>
  renderToStaticMarkup(
    <I18nProvider initialLanguage={lang}>
      <ScoreInfoModal
        isOpen
        onClose={() => undefined}
        title="T"
        setTitle={() => undefined}
        subtitle=""
        setSubtitle={() => undefined}
        composer=""
        setComposer={() => undefined}
        arranger=""
        setArranger={() => undefined}
        beamGrouping="beat"
        setBeamGrouping={() => undefined}
        setSignSetFolk={() => undefined}
        onSave={() => undefined}
        {...props}
      />
    </I18nProvider>
  );

const toolbar = (signSet: 'aeu' | 'folk'): string =>
  renderToStaticMarkup(
    <I18nProvider initialLanguage="tr">
      <ToolbarKoma onApplyKoma={() => undefined} handleButtonClick={(cb) => () => cb()} signSet={signSet} />
    </I18nProvider>
  );

const keySig = (folk: boolean, makamInput = ''): string =>
  renderToStaticMarkup(
    <I18nProvider initialLanguage="tr">
      <KeySigModal
        isOpen
        onClose={() => undefined}
        keySigInput={0}
        setKeySigInput={() => undefined}
        makamInput={makamInput}
        setMakamInput={() => undefined}
        showMakams
        folk={folk}
        keySigScope="score"
        setKeySigScope={() => undefined}
        onApply={() => undefined}
      />
    </I18nProvider>
  );

describe('M15-7c folk sign set in the interface', () => {
  it('FU1: the dialog shows the sign set choice with the Turkish tools on or when the score is folk, in both languages', () => {
    expect(info({})).not.toContain('select-sign-set');
    expect(info({ showTuning: true })).toContain('select-sign-set');
    expect(info({ signSetFolk: true })).toContain('select-sign-set');
    expect(info({ showTuning: true }, 'tr')).toContain('Halk müziği (rakamlı işaretler)');
    expect(info({ showTuning: true }, 'en')).toContain('Folk music (numbered signs)');
    expect(info({ signSetFolk: true })).toMatch(/<option value="folk" selected/);
  });

  it('FU2: the koma buttons are the eight AEU signs, or the digits 1 to 7 on a sharp and a flat in the folk set', () => {
    const aeu = toolbar('aeu');
    expect([...aeu.matchAll(/data-testid="btn-koma-(-?\d+)"/g)].map((m) => m[1])).toEqual(['-8', '-5', '-4', '-1', '1', '4', '5', '8']);
    const folk = toolbar('folk');
    expect([...folk.matchAll(/data-testid="btn-koma-(-?\d+)"/g)].map((m) => Number(m[1]))).toEqual([-7, -6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6, 7]);
    expect(folk).toContain('3 koma diyez (rakamlı)');
    expect(folk).toContain('2 koma bemol (rakamlı)');
  });

  it('FU3: the key dialog lists the folk key signature for a folk score and the makams for an art music score', () => {
    expect(keySig(false)).toContain('value="rast"');
    expect(keySig(false)).not.toContain('value="folk-b2"');
    expect(keySig(true)).toContain('value="folk-b2"');
    expect(keySig(true)).not.toContain('value="rast"');
    expect(keySig(true)).toContain('Halk müziği donanımı');
  });

  it('FU4: the folk key signature is B flat with 2 komas and is found again by its signature', () => {
    expect(FOLK_KEYS[0].keyAlters.B).toBeCloseTo(komaToAlter(-2), 9);
    expect(makamIdFor(FOLK_KEYS[0].keyAlters)).toBe('folk-b2');
    expect(makamIdFor(MAKAM_KEYS[0].keyAlters)).toBe('rast');
    expect(makamIdFor({ B: komaToAlter(-3) })).toBe('');
  });

  it('FU5: stepping the sign of a note goes by the sign set: 1 koma goes up to 4 komas in art music and to 2 komas in folk music', () => {
    const score = createEmptyScore({ measures: 1 });
    const m0 = score.measures[0];
    const note = createNote({ pitches: [createPitch('E', 5, komaToAlter(1))], baseType: 'quarter' });
    const draft = structuredClone(score);
    draft.parts[0].staves[0].measures[m0.id].voices[0].events = [note];
    const alterAfter = (set: 'aeu' | 'folk'): number => {
      const out = stepPitchAlter(note.id, 1, 0, set).apply(draft);
      const ev = out.parts[0].staves[0].measures[m0.id].voices[0].events[0];
      return ev.kind === 'note' ? ev.pitches[0].alter : NaN;
    };
    expect(alterAfter('aeu')).toBeCloseTo(komaToAlter(4), 9);
    expect(alterAfter('folk')).toBeCloseTo(komaToAlter(2), 9);
  });

  it('FU6: choosing the folk set keeps every pitch of the score and a score without the choice stays art music', () => {
    const score = createEmptyScore({ measures: 1 });
    const folk = setScoreSignSet('folk').apply(score);
    expect(folk.parts).toEqual(score.parts);
    expect(folk.measures).toEqual(score.measures);
    expect(score.meta.signSet).toBeUndefined();
  });
});
