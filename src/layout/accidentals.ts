// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Accidental state tracking within a measure according to standard engraving rules.
 *
 * An accidental carries through the rest of the measure for the same step and octave.
 */

import { Pitch } from '../core/model';
import type { KeyAlters } from '../core/pitch';
import { folkKomaFor, folkSignFor, komaGlyphFor, sameAlter, type SignSet } from '../turkish/koma';
import type { LayoutItem } from './types';
import { getKeySignatureAlter } from './keySignature';

/** True when an alteration has a sign to print: the Western signs (whole, -2..2) and the Turkish koma signs (M15-5). */
export function hasAccidentalSign(alter: number): boolean {
  return (Number.isInteger(alter) && alter >= -2 && alter <= 2) || komaGlyphFor(alter) !== undefined || folkKomaFor(alter) !== undefined;
}

/** Size of the digit over a folk sign, as a share of a time-signature digit (which is two staff spaces tall). */
const FOLK_DIGIT_SCALE = 0.42;

/**
 * The small digit written above an ordinary sharp or flat in the folk sign set (M15-7). `accX`/`accY` are the position of
 * the accidental glyph (origin at its left edge and at the height of the note); `scale` shrinks it for grace notes.
 * The digit uses the time-signature digits, which are centred on their origin.
 */
export function folkDigitItem(
  id: string,
  base: { eventId?: string; graceOf?: string; courtesy?: boolean },
  glyph: string,
  digit: number,
  accX: number,
  accY: number,
  scale: number = 1
): LayoutItem {
  const flat = glyph === 'accidentalFlat';
  return {
    id,
    ...(base.eventId !== undefined ? { eventId: base.eventId } : {}),
    ...(base.graceOf !== undefined ? { graceOf: base.graceOf } : {}),
    kind: 'glyph',
    glyph: `timeSig${digit}`,
    glyphScale: FOLK_DIGIT_SCALE * scale,
    x: accX + (flat ? 0.14 : 0.2) * scale,
    y: accY - (flat ? 2.15 : 2.0) * scale,
    ...(base.courtesy ? { courtesy: true } : {}),
  };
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
  /** The folk-set digit to print above the glyph the last processPitch call returned (M15-7), else undefined. */
  lastFolkDigit: number | undefined;
  private signSet: SignSet;
  /** M17: draw a koma sign again on later notes of the same pitch in the bar. */
  private komaReminder: boolean;
  /** Pitches that already had a koma sign in this bar. */
  private komaPrinted = new Set<string>();

  constructor(keySig: number = 0, keyAlters?: KeyAlters, signSet: SignSet = 'aeu', komaReminder: boolean = false) {
    this.keySig = keySig;
    this.keyAlters = keyAlters;
    this.signSet = signSet;
    this.komaReminder = komaReminder;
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
    this.lastFolkDigit = undefined;
    const pitchKey = `${pitch.step}${pitch.octave}`;
    const activeAlter = this.currentAlter.has(pitchKey)
      ? this.currentAlter.get(pitchKey)!
      : getKeySignatureAlter(pitch.step, this.keySig, this.keyAlters);

    // The koma reminder (M17): a later note of a pitch that already had a koma sign in this bar gets the sign again
    // (not drawn as a courtesy sign: no parentheses).
    const reminder = this.komaReminder && Math.abs(pitch.alter - Math.round(pitch.alter)) > 1e-6 && this.komaPrinted.has(pitchKey);
    if (sameAlter(pitch.alter, activeAlter) && !force && !reminder) {
      return null;
    }

    // The folk set (M15-7): the ordinary sharp or flat with a digit; it carries through the bar like any accidental.
    const folk = this.signSet === 'folk' ? folkSignFor(pitch.alter) : undefined;
    if (folk) {
      this.lastWasCourtesy = force && sameAlter(pitch.alter, activeAlter);
      this.lastFolkDigit = folk.digit;
      this.currentAlter.set(pitchKey, pitch.alter);
      this.komaPrinted.add(pitchKey);
      return folk.glyph;
    }

    // The Turkish koma signs (M15-1); the sign carries through the bar like any other accidental.
    const komaGlyph = komaGlyphFor(pitch.alter);
    if (komaGlyph) {
      this.lastWasCourtesy = force && sameAlter(pitch.alter, activeAlter);
      this.currentAlter.set(pitchKey, pitch.alter);
      this.komaPrinted.add(pitchKey);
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
