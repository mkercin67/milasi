// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { createEmptyScore, createNote, createPitch } from '../../src/core/factory';
import { setLyrics } from '../../src/core/commands';
import { extractLyricsText } from '../../src/core/lyricsText';

describe('M32-6: plain-text lyrics (extractLyricsText)', () => {
  it('returns nothing for a score with no lyrics', () => {
    const score = createEmptyScore({ numMeasures: 2 });
    expect(extractLyricsText(score)).toEqual([]);
  });

  it('joins hyphenated syllables into words and drops melisma extenders, as one line without a manual system break', () => {
    const score = createEmptyScore({ numMeasures: 2, timeSig: { num: 2, den: 4 } });
    const m0Id = score.measures[0].id;
    const m1Id = score.measures[1].id;
    const n1 = createNote({ pitches: [createPitch('C', 4)], baseType: 'quarter' });
    const n2 = createNote({ pitches: [createPitch('D', 4)], baseType: 'quarter' });
    const n3 = createNote({ pitches: [createPitch('E', 4)], baseType: 'half' });
    score.parts[0].staves[0].measures[m0Id].voices[0].events = [n1, n2];
    score.parts[0].staves[0].measures[m1Id].voices[0].events = [n3];

    let s = setLyrics(n1.id, 'Süt-').apply(score);
    s = setLyrics(n2.id, 'iç').apply(s);
    s = setLyrics(n3.id, 'tim_').apply(s);

    expect(extractLyricsText(s)).toEqual([{ verse: 1, lines: ['Sütiç tim'] }]);
  });

  it('starts a new line at each measure with a manual system break (M32-6)', () => {
    const score = createEmptyScore({ numMeasures: 3, timeSig: { num: 2, den: 4 } });
    const [m0, m1, m2] = score.measures;
    m1.systemBreakBefore = true;
    const n1 = createNote({ pitches: [createPitch('C', 4)], baseType: 'half' });
    const n2 = createNote({ pitches: [createPitch('D', 4)], baseType: 'half' });
    const n3 = createNote({ pitches: [createPitch('E', 4)], baseType: 'half' });
    score.parts[0].staves[0].measures[m0.id].voices[0].events = [n1];
    score.parts[0].staves[0].measures[m1.id].voices[0].events = [n2];
    score.parts[0].staves[0].measures[m2.id].voices[0].events = [n3];

    let s = setLyrics(n1.id, 'Bir').apply(score);
    s = setLyrics(n2.id, 'iki').apply(s);
    s = setLyrics(n3.id, 'üç').apply(s);

    expect(extractLyricsText(s)).toEqual([{ verse: 1, lines: ['Bir', 'iki üç'] }]);
  });

  it('keeps every used verse, sorted, each with its own lines', () => {
    const score = createEmptyScore({ numMeasures: 1 });
    const m0Id = score.measures[0].id;
    const n1 = createNote({ pitches: [createPitch('C', 4)], baseType: 'quarter' });
    score.parts[0].staves[0].measures[m0Id].voices[0].events = [n1];

    let s = setLyrics(n1.id, 'bir', 2).apply(score);
    s = setLyrics(n1.id, 'one', 1).apply(s);

    expect(extractLyricsText(s)).toEqual([
      { verse: 1, lines: ['one'] },
      { verse: 2, lines: ['bir'] },
    ]);
  });
});
