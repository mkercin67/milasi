// SPDX-License-Identifier: GPL-3.0-or-later
// M12-3: the dialogs and buttons of chord symbols and fingering numbers.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { commonChordTexts } from '../../src/core/chordSymbol';
import { createEmptyScore, createNote, createPitch, createRest } from '../../src/core/factory';
import type { Finger, NoteEvent, Score } from '../../src/core/model';
import { setFingering, setFingerings } from '../../src/core/notationCommands';
import { validateScore } from '../../src/core/validate';
import { ChordSymbolModal } from '../../src/ui/app/modals/ChordSymbolModal';
import { FingeringModal } from '../../src/ui/app/modals/FingeringModal';
import { I18nProvider } from '../../src/ui/i18n';
import { ToolbarNotations } from '../../src/ui/toolbar/ToolbarNotations';

const noop = () => undefined;

const chordDialog = (text: string, hasSymbol: boolean, lang: 'tr' | 'en' = 'tr', isOpen = true) =>
  renderToStaticMarkup(
    <I18nProvider initialLanguage={lang}>
      <ChordSymbolModal isOpen={isOpen} onClose={noop} text={text} setText={noop} common={commonChordTexts(0)} hasSymbol={hasSymbol} onApply={noop} onRemove={noop} />
    </I18nProvider>
  );
const fingerDialog = (fingers: Array<Finger | undefined>, lang: 'tr' | 'en' = 'tr') =>
  renderToStaticMarkup(
    <I18nProvider initialLanguage={lang}>
      <FingeringModal
        isOpen
        onClose={noop}
        tones={fingers.map((finger, index) => ({ index, label: `T${index}`, finger })).reverse()}
        onSetFinger={noop}
        onApply={noop}
      />
    </I18nProvider>
  );
const toolbar = (props: Partial<React.ComponentProps<typeof ToolbarNotations>>, lang: 'tr' | 'en' = 'tr') =>
  renderToStaticMarkup(
    <I18nProvider initialLanguage={lang}>
      <ToolbarNotations handleButtonClick={(cb) => () => cb()} {...props} />
    </I18nProvider>
  );

describe('M12-3: chord symbols and fingering in the interface', () => {
  it('CU1: the dialog offers the chords of the key: I, ii, iii, IV, V, V7, vi with the right accidentals', () => {
    expect(commonChordTexts(0)).toEqual(['C', 'Dm', 'Em', 'F', 'G', 'G7', 'Am']);
    expect(commonChordTexts(1)).toEqual(['G', 'Am', 'Bm', 'C', 'D', 'D7', 'Em']);
    expect(commonChordTexts(2)).toEqual(['D', 'Em', 'F#m', 'G', 'A', 'A7', 'Bm']);
    expect(commonChordTexts(-1)).toEqual(['F', 'Gm', 'Am', 'Bb', 'C', 'C7', 'Dm']);
    expect(commonChordTexts(-3)).toEqual(['Eb', 'Fm', 'Gm', 'Ab', 'Bb', 'Bb7', 'Cm']);
    expect(commonChordTexts(6)).toEqual(['F#', 'G#m', 'A#m', 'B', 'C#', 'C#7', 'D#m']);
    expect(commonChordTexts(-6)).toEqual(['Gb', 'Abm', 'Bbm', 'Cb', 'Db', 'Db7', 'Ebm']);
  });

  it('CU2: setFingerings sets every tone of a note in one command, removes with undefined, and leaves rests and bad numbers alone', () => {
    const score: Score = createEmptyScore({ numMeasures: 1 });
    const chord = createNote({ pitches: [createPitch('C', 4, 0), createPitch('E', 4, 0), createPitch('G', 4, 0)], baseType: 'half' });
    const rest = createRest({ baseType: 'half' });
    score.parts[0].staves[0].measures[score.measures[0].id].voices[0].events = [chord, rest];
    const a = setFingerings(chord.id, [1, undefined, 5]).apply(score);
    const tones = (a.parts[0].staves[0].measures[a.measures[0].id].voices[0].events[0] as NoteEvent).pitches.map((p) => p.fingering);
    expect(tones).toEqual([1, undefined, 5]);
    const b = setFingerings(chord.id, [undefined, 2, undefined]).apply(a);
    expect((b.parts[0].staves[0].measures[b.measures[0].id].voices[0].events[0] as NoteEvent).pitches.map((p) => p.fingering)).toEqual([undefined, 2, undefined]);
    expect(setFingerings(rest.id, [3]).apply(b)).toEqual(b);
    const bad = setFingerings(chord.id, [9 as never, 1]).apply(b);
    expect((bad.parts[0].staves[0].measures[bad.measures[0].id].voices[0].events[0] as NoteEvent).pitches.map((p) => p.fingering)).toEqual([undefined, 1, undefined]);
    expect(validateScore(a).filter((p) => p.severity === 'error')).toEqual([]);
    expect(setFingering(chord.id, 0, 4).apply(a)).not.toEqual(a);
  });

  it('CU3: the chord dialog shows a preview in canonical form and says whether the text is a known chord', () => {
    const known = chordDialog('D#m', true);
    expect(known).toContain('data-testid="modal-chord-symbol"');
    expect(known).toMatch(/data-testid="chord-preview"[^>]*>D♯m</);
    expect(known).toContain('Akor olarak anlaşıldı');
    const text = chordDialog('C7(b9)', false);
    expect(text).toMatch(/data-testid="chord-preview"[^>]*>C7\(b9\)</);
    expect(text).toContain('metin olarak kalır');
    const empty = chordDialog('', false);
    expect(empty).not.toContain('data-testid="chord-understood"');
    expect(chordDialog('D#m', true, 'en')).toContain('Understood as a chord');
    expect(chordDialog('D#m', true, 'tr', false)).toBe('');
  });

  it('CU4: the chord dialog offers the chords of the key as buttons, and Remove only when the note has a symbol', () => {
    const html = chordDialog('', false);
    for (const c of ['C', 'Dm', 'Em', 'F', 'G', 'G7', 'Am']) expect(html).toContain(`data-testid="btn-chord-${c}"`);
    expect(html).toMatch(/data-testid="btn-remove-chord-symbol"[^>]*disabled/);
    expect(chordDialog('Am', true)).not.toMatch(/data-testid="btn-remove-chord-symbol"[^>]*disabled/);
    expect(html).toContain('data-testid="btn-apply-chord-symbol"');
  });

  it('CU5: the fingering dialog has a row per tone with 0 to 5 and none, the chosen finger pressed, the highest tone first', () => {
    const html = fingerDialog([1, undefined, 5]);
    for (let i = 0; i < 3; i++) {
      for (const f of [0, 1, 2, 3, 4, 5]) expect(html).toContain(`data-testid="btn-finger-${i}-${f}"`);
      expect(html).toContain(`data-testid="btn-finger-${i}-none"`);
    }
    expect(html).toMatch(/data-testid="btn-finger-0-1"[^>]*aria-pressed="true"/);
    expect(html).toMatch(/data-testid="btn-finger-0-2"[^>]*aria-pressed="false"/);
    expect(html).toMatch(/data-testid="btn-finger-1-none"[^>]*aria-pressed="true"/);
    expect(html).toMatch(/data-testid="btn-finger-2-5"[^>]*aria-pressed="true"/);
    expect(html.indexOf('finger-row-2')).toBeLessThan(html.indexOf('finger-row-0'));
    expect(html).toContain('Parmak numaraları');
    expect(fingerDialog([1], 'en')).toContain('Finger numbers');
  });

  it('CU6: the toolbar has the chord and finger buttons, enabled by what is selected, in both languages', () => {
    const off = toolbar({ onOpenChordSymbol: noop, onOpenFingering: noop });
    expect(off).toMatch(/data-testid="btn-chord-symbol"[^>]*disabled/);
    expect(off).toMatch(/data-testid="btn-fingering"[^>]*disabled/);
    const on = toolbar({ onOpenChordSymbol: noop, canOpenChordSymbol: true, hasChordSymbol: true, onOpenFingering: noop, canOpenFingering: true, hasFingering: false });
    expect(on).not.toMatch(/data-testid="btn-chord-symbol"[^>]*disabled/);
    expect(on).toMatch(/data-testid="btn-chord-symbol"[^>]*aria-pressed="true"/);
    expect(on).toMatch(/data-testid="btn-fingering"[^>]*aria-pressed="false"/);
    expect(on).toContain('Akor');
    expect(on).toContain('Parmak');
    expect(toolbar({ onOpenChordSymbol: noop, onOpenFingering: noop }, 'en')).toContain('Chord');
    expect(toolbar({})).not.toContain('btn-chord-symbol');
  });
});
