// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Accidental state tracking within a measure according to standard engraving rules.
 *
 * An accidental carries through the rest of the measure for the same step and octave.
 */

import { Pitch } from '../core/model';
import type { KeyAlters } from '../core/pitch';
import { komaGlyphFor, sameAlter } from '../turkish/koma';
import { getKeySignatureAlter } from './keySignature';

/** True when an alteration has a sign to print: the Western signs (whole, -2..2) and the Turkish koma signs (M15-5). */
export function hasAccidentalSign(alter: number): boolean {
  return (Number.isInteger(alter) && alter >= -2 && alter <= 2) || komaGlyphFor(alter) !== undefined;
}

/**
 * Manages active chromatic alterations for pitches within a single measure.
 */
export class MeasureAccidentalTracker {
  private keySig: number;
  private keyAlters: KeyAlters | undefined;
  private currentAlter: Map<string, number> = new Map();
  /** True when the last processPitch call printed an accidental only because it was forced. */
  lastWasCourtesy = false;

  constructor(keySig: number = 0, keyAlters?: KeyAlters) {
    this.keySig = keySig;
    this.keyAlters = keyAlters;
  }

  /**
   * Determines whether an accidental glyph is required for a pitch and updates state.
   *
   * @param pitch - The pitch to evaluate.
   * @param force - Print the accidental even when it is not required (courtesy accidental).
   * @returns SMuFL accidental glyph name, or null if no accidental should be drawn.
   */
  processPitch(pitch: Pitch, force: boolean = false): string | null {
    this.lastWasCourtesy = false;
    const pitchKey = `${pitch.step}${pitch.octave}`;
    const activeAlter = this.currentAlter.has(pitchKey)
      ? this.currentAlter.get(pitchKey)!
      : getKeySignatureAlter(pitch.step, this.keySig, this.keyAlters);

    if (sameAlter(pitch.alter, activeAlter) && !force) {
      return null;
    }

    // The Turkish koma signs (M15-1); the sign carries through the bar like any other accidental.
    const komaGlyph = komaGlyphFor(pitch.alter);
    if (komaGlyph) {
      this.lastWasCourtesy = force && sameAlter(pitch.alter, activeAlter);
      this.currentAlter.set(pitchKey, pitch.alter);
      return komaGlyph;
    }

    // Other non-integer alterations (microtones) have no sign yet
    if (!Number.isInteger(pitch.alter) || pitch.alter < -2 || pitch.alter > 2) {
      console.warn(
        `[ScoreForge layout] Microtonal accidental not yet supported: alter=${pitch.alter}`
      );
      return null;
    }

    this.lastWasCourtesy = force && sameAlter(pitch.alter, activeAlter);
    this.currentAlter.set(pitchKey, pitch.alter);

    switch (pitch.alter) {
      case 0:
        return 'accidentalNatural';
      case 1:
        return 'accidentalSharp';
      case -1:
        return 'accidentalFlat';
      case 2:
        return 'accidentalDoubleSharp';
      case -2:
        return 'accidentalDoubleFlat';
      default:
        return null;
    }
  }
}
