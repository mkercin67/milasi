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
