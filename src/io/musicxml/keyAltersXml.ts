// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Non-standard key signatures in MusicXML (M15-5): `<key>` with `key-step` / `key-alter` pairs instead of `<fifths>`.
 * Pure helpers shared by the importer and the exporter.
 */
import type { PitchStep } from '../../core/model';
import type { KeyAlters } from '../../core/pitch';
import { KOMA_SEMITONES, sameAlter } from '../../turkish/koma';
import { el, leaf, textContent, type XmlElement } from '../xml/xml';

const STEPS: readonly string[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];

export interface ReadKeyAlters {
  keyAlters?: KeyAlters;
  /** A value other than whole semitones or half steps was left out. */
  unsupported: boolean;
  /** A half-step value (±0.5) was read as one koma. */
  komaRead: boolean;
}

/** Reads the key-step / key-alter pairs of a `<key>` element; `keyAlters` is undefined when there are none. */
export function readKeyAlters(key: XmlElement): ReadKeyAlters {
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
    let alter: number | undefined;
    if (Number.isInteger(a) && Math.abs(a) <= 2) alter = a;
    else if (Math.abs(a) === 0.5) {
      alter = a > 0 ? KOMA_SEMITONES : -KOMA_SEMITONES;
      out.komaRead = true;
    }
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
