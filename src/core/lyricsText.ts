// SPDX-License-Identifier: GPL-3.0-or-later
/** Plain-text reconstruction of a score's lyrics, grouped into lines at manual system breaks (M32-6). */

import { Score } from './model';

export interface LyricsVerseText {
  verse: number;
  lines: string[];
}

/**
 * Strips a trailing word-continuation hyphen ("-") or melisma extender ("_") from a stored
 * syllable, reporting whether the next syllable of the same word should join with no space.
 */
function cleanSyllable(text: string): { display: string; continues: boolean } {
  if (text.endsWith('-')) return { display: text.slice(0, -1), continues: true };
  if (text.endsWith('_')) return { display: text.slice(0, -1), continues: false };
  return { display: text, continues: false };
}

/**
 * The lyrics of every verse used anywhere in the score, as plain readable text: syllables joined
 * into words (a trailing "-" joins the next syllable with no space; a trailing "_" melisma marker
 * is just dropped), with a new line started at each measure that has a manual system break
 * (`MeasureDef.systemBreakBefore`, set by the user, never by screen width or zoom). A score with
 * no manual system break comes back as a single line per verse. Verses with no text anywhere are
 * left out; the result is sorted by verse number.
 */
export function extractLyricsText(score: Score): LyricsVerseText[] {
  const finishedLines = new Map<number, string[]>();
  const currentLine = new Map<number, string>();
  const joinsNoSpace = new Map<number, boolean>();

  const breakLine = (verse: number) => {
    const line = currentLine.get(verse);
    if (line) {
      if (!finishedLines.has(verse)) finishedLines.set(verse, []);
      finishedLines.get(verse)!.push(line);
    }
    currentLine.set(verse, '');
    joinsNoSpace.set(verse, false);
  };

  for (const mDef of score.measures) {
    if (mDef.systemBreakBefore) {
      for (const verse of currentLine.keys()) breakLine(verse);
    }
    for (const part of score.parts) {
      for (const staff of part.staves) {
        const sm = staff.measures[mDef.id];
        if (!sm) continue;
        for (const v of sm.voices) {
          for (const ev of v.events) {
            if (ev.kind !== 'note' || !ev.lyrics) continue;
            for (const l of ev.lyrics) {
              if (!l.text) continue;
              const { display, continues } = cleanSyllable(l.text);
              const line = currentLine.get(l.verse) ?? '';
              const noSpace = joinsNoSpace.get(l.verse) ?? false;
              currentLine.set(l.verse, line === '' || noSpace ? line + display : `${line} ${display}`);
              joinsNoSpace.set(l.verse, continues);
            }
          }
        }
      }
    }
  }
  for (const verse of currentLine.keys()) breakLine(verse);

  return Array.from(finishedLines.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([verse, lines]) => ({ verse, lines }));
}
