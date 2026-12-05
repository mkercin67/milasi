// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Turkish koma accidentals of the Arel-Ezgi-Uzdilek (AEU) system (M15-1).
 *
 * The value of a note stays in `Pitch.alter` (semitones), so the file format does not change. A whole tone is divided
 * into 9 komas, so one koma is 2/9 of a semitone (22.2 cents). All the numbers of the system live in this file.
 */

/** One koma in semitones: the tone divided by 9. */
export const KOMA_SEMITONES = 2 / 9;

/** Two alterations closer than this (in semitones) are the same one; it absorbs rounding of the division by 9. */
const SAME_ALTER_TOLERANCE = 1e-6;

/** The AEU signs: komas above (positive) or below (negative) the natural note, and the SMuFL glyph of each. */
const KOMA_GLYPHS: ReadonlyArray<readonly [number, string]> = [
  [1, 'accidentalKomaSharp'],
  [4, 'accidentalBakiyeSharp'],
  [5, 'accidentalKucukMucennebSharp'],
  [8, 'accidentalBuyukMucennebSharp'],
  [-1, 'accidentalKomaFlat'],
  [-4, 'accidentalBakiyeFlat'],
  [-5, 'accidentalKucukMucennebFlat'],
  [-8, 'accidentalBuyukMucennebFlat'],
];

/** The koma counts that have a sign, from the lowest to the highest. */
export const KOMA_COUNTS: readonly number[] = KOMA_GLYPHS.map(([count]) => count).sort((a, b) => a - b);

/** The alteration in semitones of a number of komas (0 gives 0). */
export function komaToAlter(komas: number): number {
  return komas * KOMA_SEMITONES;
}

/** True when the two alterations are the same one (equal up to rounding). */
export function sameAlter(a: number, b: number): boolean {
  return Math.abs(a - b) < SAME_ALTER_TOLERANCE;
}

/** The number of komas of an alteration when it is one of the AEU signs, else undefined (whole or other values). */
export function alterToKoma(alter: number): number | undefined {
  return KOMA_COUNTS.find((count) => sameAlter(alter, komaToAlter(count)));
}

/** The SMuFL glyph name of the AEU sign for an alteration, or undefined when it has none. */
export function komaGlyphFor(alter: number): string | undefined {
  const count = alterToKoma(alter);
  return KOMA_GLYPHS.find(([c]) => c === count)?.[1];
}

/** Every alteration that has a sign (the Western ones and the AEU ones), lowest first: the steps of the koma keys. */
export const ALTER_LADDER: readonly number[] = [-2, -1, 0, 1, 2, ...KOMA_COUNTS.map(komaToAlter)].sort((a, b) => a - b);

/** The next sign above (direction 1) or below (direction -1) an alteration; at the end of the ladder it stays. */
export function stepAlter(alter: number, direction: 1 | -1): number {
  const candidates = direction > 0 ? ALTER_LADDER.filter((a) => a > alter && !sameAlter(a, alter)) : ALTER_LADDER.filter((a) => a < alter && !sameAlter(a, alter)).reverse();
  return candidates[0] ?? alter;
}

/** The short name of a koma alteration for note labels, such as "+4" or "-1"; undefined for other values. */
export function komaLabelSuffix(alter: number): string | undefined {
  const count = alterToKoma(alter);
  return count === undefined ? undefined : `${count > 0 ? '+' : ''}${count}`;
}

/** What the editor does to the selected notes with the koma signs: give a sign, or move one step up or down. */
export type KomaAction = (action: { type: 'set'; komas: number } | { type: 'step'; direction: 1 | -1 }) => void;
