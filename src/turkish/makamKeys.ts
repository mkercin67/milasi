// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Makam key signatures (M15-5): the accidentals written at the start of a piece in a makam, in the Arel-Ezgi-Uzdilek
 * (AEU) notation. Only makams whose signature the owner has checked against a named source are listed here.
 *
 * Decision 6 of docs/design/m15-turkish-koma.md: a plain ♯ stays one semitone, so the bakiye sharp of "Fa diyez" is
 * stored as alter 1 and the koma flat of "Si koma bemol" as -1 koma.
 */
import type { PitchStep } from '../core/model';
import type { KeyAlters } from '../core/pitch';
import { sameAlter, komaToAlter } from './koma';

export interface MakamKey {
  /** Stable id, also the i18n key suffix (`makam.<id>`). */
  id: string;
  keyAlters: KeyAlters;
}

/**
 * Source for Rast: the owner's Rast score (G-based, B koma flat, F bakiye sharp), checked by the owner.
 * Further makams are added only from a named source the owner has checked.
 */
export const MAKAM_KEYS: readonly MakamKey[] = [{ id: 'rast', keyAlters: { B: komaToAlter(-1), F: 1 } }];

/**
 * Folk music key signatures (M15-7): signatures of Turkish folk music scores in the numbered-koma set. Source: the TRT
 * Müzik Dairesi THM repertoire pages the owner checked (Çanakkale İçinde, Uca Dağların Başında, Dost Dost Diye and
 * others): a B flat with the digit 2 in the key signature. More are added only from a source the owner has checked.
 */
export const FOLK_KEYS: readonly MakamKey[] = [{ id: 'folk-b2', keyAlters: { B: komaToAlter(-2) } }];

function sameKeyAlters(a: KeyAlters, b: KeyAlters): boolean {
  const steps = new Set([...Object.keys(a), ...Object.keys(b)] as PitchStep[]);
  for (const s of steps) if (!sameAlter(a[s] ?? 0, b[s] ?? 0)) return false;
  return true;
}

/** The makam (or folk key) whose signature is exactly `keyAlters`, if any. */
export function makamIdFor(keyAlters: KeyAlters | undefined): string {
  if (!keyAlters) return '';
  return [...MAKAM_KEYS, ...FOLK_KEYS].find((m) => sameKeyAlters(m.keyAlters, keyAlters))?.id ?? '';
}
