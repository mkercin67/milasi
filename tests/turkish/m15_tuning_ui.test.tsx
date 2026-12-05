// SPDX-License-Identifier: GPL-3.0-or-later
// M15-8b: the AEU tuning in the interface and in files: the command, the box of the score information dialog, MusicXML.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createEmptyScore, createNote, createPitch } from '../../src/core/factory';
import type { Score } from '../../src/core/model';
import { setScoreMetadata, setScoreTuning } from '../../src/core/structureCommands';
import { exportMusicXml } from '../../src/io/musicxml/export';
import { importMusicXml } from '../../src/io/musicxml/import';
import { komaToAlter } from '../../src/turkish/koma';
import { ScoreInfoModal } from '../../src/ui/app/modals/ScoreInfoModal';
import { I18nProvider } from '../../src/ui/i18n';

function scoreWith(alter: number): Score {
  const score = createEmptyScore({ numMeasures: 1 } as never);
  score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = [createNote({ pitches: [createPitch('B', 4, alter)], baseType: 'whole' })];
  return score;
}

const dialog = (props: { tuningAeu?: boolean; showTuning?: boolean }, lang: 'tr' | 'en' = 'tr'): string =>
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
        setTuningAeu={() => undefined}
        onSave={() => undefined}
        {...props}
      />
    </I18nProvider>
  );

describe('M15-8b AEU tuning in the interface and in files', () => {
  it('TB1: setScoreTuning sets and clears the tuning, leaves the old score unchanged, and clearing leaves no field', () => {
    const score = createEmptyScore({ numMeasures: 1 } as never);
    const on = setScoreTuning('aeu').apply(score);
    expect(on.meta.tuning).toBe('aeu');
    expect(score.meta.tuning).toBeUndefined();
    const off = setScoreTuning(undefined).apply(on);
    expect('tuning' in off.meta).toBe(false);
  });

  it('TB2: saving the title and names of the dialog keeps the tuning', () => {
    const on = setScoreTuning('aeu').apply(createEmptyScore({ numMeasures: 1 } as never));
    expect(setScoreMetadata({ title: 'Yeni', composer: 'X' }).apply(on).meta.tuning).toBe('aeu');
  });

  it('TB3: the dialog shows the tuning box only with the Turkish tools on, or when the score already has the tuning, in both languages', () => {
    expect(dialog({})).not.toContain('checkbox-tuning-aeu');
    expect(dialog({ showTuning: true })).toContain('checkbox-tuning-aeu');
    expect(dialog({ tuningAeu: true })).toContain('checkbox-tuning-aeu');
    expect(dialog({ showTuning: true }, 'tr')).toContain('Türk müziği akordu (AEU)');
    expect(dialog({ showTuning: true }, 'en')).toContain('Turkish music tuning (AEU)');
  });

  it('TB4: MusicXML writes the tuning as a program field and reads it back; a score with no tuning writes nothing', () => {
    const xml = exportMusicXml(setScoreTuning('aeu').apply(scoreWith(0)));
    expect(xml).toContain('name="milasi-tuning"');
    expect(importMusicXml(xml).score.meta.tuning).toBe('aeu');
    expect(exportMusicXml(scoreWith(0))).not.toContain('milasi-tuning');
    expect(importMusicXml(exportMusicXml(scoreWith(0))).score.meta.tuning).toBeUndefined();
  });

  it('TB5: a file with koma signs and no tuning gets the hint in the import report; with the tuning, or without koma, it does not', () => {
    const koma = scoreWith(komaToAlter(-1));
    expect(importMusicXml(exportMusicXml(koma)).issues.map((i) => i.code)).toContain('tuning-hint');
    expect(importMusicXml(exportMusicXml(setScoreTuning('aeu').apply(koma))).issues.map((i) => i.code)).not.toContain('tuning-hint');
    expect(importMusicXml(exportMusicXml(scoreWith(0))).issues.map((i) => i.code)).not.toContain('tuning-hint');
  });
});
