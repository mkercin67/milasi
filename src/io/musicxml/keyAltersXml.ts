// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Non-standard key signatures in MusicXML (M15-5): `<key>` with `key-step` / `key-alter` pairs instead of `<fifths>`.
 * Pure helpers shared by the importer and the exporter.
 */
import type { PitchStep } from '../../core/model';
import type { KeyAlters } from '../../core/pitch';
import { FOLK_MAX_KOMAS, KOMA_COUNTS, KOMA_SEMITONES, komaToAlter, sameAlter } from '../../turkish/koma';
import { el, leaf, textContent, type XmlElement } from '../xml/xml';

const STEPS: readonly string[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];

export interface XmlAlter {
  /** The alteration in semitones as MiLaSi stores it; undefined when it has no sign. */
  alter?: number;
  /** A fractional value was read as the nearest koma sign (an approximation). */
  interpreted: boolean;
  /** The value has no sign and was moved to the nearest whole semitone (only when rounding was asked for). */
  rounded?: boolean;
}

/**
 * Reads a MusicXML `alter` value (semitones, may be fractional). Whole values up to two semitones stay as they are;
 * ±0.5 (the usual quarter tone) is one koma; any other value within a small tolerance of 1, 4, 5 or 8 komas
 * (2/9 semitone each, which also covers 53 equal divisions, 12/53 semitone each) becomes that koma sign.
 * With `folk` (the folk sign set, M15-7) every count from 1 to 7 komas is a sign, not only 1, 4, 5 and 8.
 * With `round` any other value (tuning offsets of a few cents, Arabic quarter tones) goes to the nearest whole semitone
 * instead of being refused, so a note is never lost for its tuning.
 */
export function readXmlAlter(a: number, round = false, folk = false): XmlAlter {
  if (!Number.isFinite(a)) return { interpreted: false };
  if (Number.isInteger(a)) return Math.abs(a) <= 2 ? { alter: a, interpreted: false } : { interpreted: false };
  if (Math.abs(a) === 0.5) return { alter: a > 0 ? KOMA_SEMITONES : -KOMA_SEMITONES, interpreted: true };
  const k = Math.round(a / KOMA_SEMITONES);
  const count = Math.abs(k);
  if ((KOMA_COUNTS.includes(count) || (folk && count >= 1 && count <= FOLK_MAX_KOMAS)) && Math.abs(a - k * KOMA_SEMITONES) <= 0.01 * count + 0.01) {
    // an exact koma value (what MiLaSi writes itself) is not an approximation
    return { alter: komaToAlter(k), interpreted: Math.abs(a - k * KOMA_SEMITONES) > 1e-6 };
  }
  if (round) return { alter: Math.max(-2, Math.min(2, Math.round(a) || 0)), interpreted: false, rounded: true };
  return { interpreted: false };
}

export interface ReadKeyAlters {
  keyAlters?: KeyAlters;
  /** A value other than whole semitones or half steps was left out. */
  unsupported: boolean;
  /** A half-step value (±0.5) was read as one koma. */
  komaRead: boolean;
}

/** Reads the key-step / key-alter pairs of a `<key>` element; `keyAlters` is undefined when there are none. */
export function readKeyAlters(key: XmlElement, folk = false): ReadKeyAlters {
  const out: ReadKeyAlters = { unsupported: false, komaRead: false };
  const steps: string[] = [];
  const alters: number[] = [];
  for (const c of key.children) {
    if (typeof c === 'string') continue;
    if (c.name === 'key-step') steps.push(textContent(c).trim());
    else if (c.name === 'key-alter') alters.push(Number(textContent(c).trim()));
  }
  if (steps.length === 0) return out;
  const result: KeyAlters = {};
  steps.forEach((s, i) => {
    const a = alters[i];
    if (!STEPS.includes(s) || a === undefined || !Number.isFinite(a)) {
      out.unsupported = true;
      return;
    }
    const read = readXmlAlter(a, false, folk);
    const alter = read.alter;
    if (read.interpreted) out.komaRead = true;
    if (alter === undefined) out.unsupported = true;
    else if (alter !== 0) result[s as PitchStep] = alter;
  });
  if (Object.keys(result).length > 0) out.keyAlters = result;
  return out;
}

/** The `<key>` element of a custom key signature: one key-step / key-alter pair per altered letter. */
export function keyAltersElement(keyAlters: KeyAlters): XmlElement {
  const children: XmlElement[] = [];
  for (const step of STEPS) {
    const a = keyAlters[step as PitchStep];
    if (a === undefined || a === 0) continue;
    const written = sameAlter(a, KOMA_SEMITONES) ? 0.5 : sameAlter(a, -KOMA_SEMITONES) ? -0.5 : Number(a.toFixed(3));
    children.push(leaf('key-step', step), leaf('key-alter', written));
  }
  return el('key', {}, ...children);
}

/**
 * True when a MusicXML `alter` value is 2 or 3 komas (2/9 and 3/9 of a semitone, also the 53-division values): the only
 * sizes that the art music signs do not have and the folk music signs do (M15-7). Used to tell a folk score without the
 * MiLaSi flag; the tolerance is small so that quarter tones (0.5) and three quarter tones (1.5) never match.
 */
export function isFolkOnlyAlter(a: number): boolean {
  if (!Number.isFinite(a)) return false;
  const magnitude = Math.abs(a);
  // 2 komas: 0.4444 (MiLaSi) and 0.4528 (53 divisions) match; 0.432, an odd offset seen in a real file, does not.
  return Math.abs(magnitude - 2 * KOMA_SEMITONES) <= 0.01 || Math.abs(magnitude - 3 * KOMA_SEMITONES) <= 0.015;
}
