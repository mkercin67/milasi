// SPDX-License-Identifier: GPL-3.0-or-later
// M13-3c-6: searching the 128 sounds by English and Turkish names.
import { describe, expect, it } from 'vitest';
import { GM_PROGRAM_NAMES, GM_TURKISH_NAMES, foldForSearch, gmProgramName, searchSounds } from '../../src/playback/gmNames';

describe('M13-3c-6 sound search', () => {
  it('SQ1: there is a Turkish name for each of the 128 sounds, none empty', () => {
    expect(GM_TURKISH_NAMES).toHaveLength(128);
    expect(GM_TURKISH_NAMES.every((n) => n.trim().length > 0)).toBe(true);
    expect(GM_TURKISH_NAMES[73]).toBe('Flüt');
    expect(GM_PROGRAM_NAMES[73]).toBe('Flute');
    expect(GM_TURKISH_NAMES[40]).toBe('Keman');
    expect(GM_PROGRAM_NAMES[40]).toBe('Violin');
  });

  it('SQ2: an empty or blank query gives every sound in the order of the programs', () => {
    const all = Array.from({ length: 128 }, (_, i) => i);
    expect(searchSounds('')).toEqual(all);
    expect(searchSounds('   ')).toEqual(all);
  });

  it('SQ3: English names are found in any case and as a part of a word', () => {
    expect(searchSounds('flute')).toEqual([73, 75]);
    expect(searchSounds('FLUTE')).toEqual([73, 75]);
    expect(searchSounds('pian').slice(0, 3)).toEqual([0, 1, 2]);
    expect(searchSounds('violin')).toEqual([40]);
  });

  it('SQ4: Turkish names are found, with or without the Turkish letters and with the capital dotted İ', () => {
    for (const q of ['flüt', 'FLÜT', 'flut']) expect(searchSounds(q)).toContain(73);
    expect(searchSounds('keman')).toContain(40);
    expect(searchSounds('klarnet')).toContain(71);
    expect(searchSounds('KLARNET')).toContain(71);
    expect(searchSounds('İngiliz')).toEqual([69]);
    expect(searchSounds('ingiliz')).toEqual([69]);
    expect(searchSounds('çelo')).toEqual([]);
    expect(searchSounds('cello')).toEqual([42]);
  });

  it('SQ5: the Turkish instruments that have no sound of their own lead to the nearest one', () => {
    expect(searchSounds('bağlama')).toEqual([104]);
    expect(searchSounds('saz')).toEqual([104]);
    expect(searchSounds('ney')).toEqual([77]);
    expect(searchSounds('kanun')).toEqual([15]);
    expect(searchSounds('zurna')).toEqual([111]);
  });

  it('SQ6: every word of the query must match; the words may be in any order; a query with no match gives nothing', () => {
    expect(searchSounds('gitar naylon')).toEqual([24]);
    expect(searchSounds('naylon gitar')).toEqual([24]);
    expect(searchSounds('guitar nylon')).toEqual([24]);
    expect(searchSounds('xyz')).toEqual([]);
    expect(searchSounds('flute gitar')).toEqual([]);
  });

  it('SQ7: folding turns the Turkish letters into plain ones and keeps other text', () => {
    expect(foldForSearch('ÇİĞDEM Şişli ıspanak Öğüt')).toBe('cigdem sisli ispanak ogut');
    expect(foldForSearch(gmProgramName(24))).toBe('acoustic guitar (nylon)');
  });
});
