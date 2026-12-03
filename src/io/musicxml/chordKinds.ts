// SPDX-License-Identifier: GPL-3.0-or-later
/** MusicXML `<kind>` values of the chord kinds MiLaSi knows (M12-4), and the longer list that is read as text. */
import type { ChordKind } from '../../core/model';

export const KIND_TO_MUSICXML: Record<ChordKind, string> = {
  major: 'major',
  minor: 'minor',
  dominant7: 'dominant',
  major7: 'major-seventh',
  minor7: 'minor-seventh',
  diminished: 'diminished',
  diminished7: 'diminished-seventh',
  'half-diminished': 'half-diminished',
  augmented: 'augmented',
  sus4: 'suspended-fourth',
  sus2: 'suspended-second',
  major6: 'major-sixth',
  minor6: 'minor-sixth',
  dominant9: 'dominant-ninth',
  power: 'power',
};

export const MUSICXML_TO_KIND: ReadonlyMap<string, ChordKind> = new Map(
  (Object.entries(KIND_TO_MUSICXML) as Array<[ChordKind, string]>).map(([kind, xml]) => [xml, kind] as const)
);

/** Kinds MiLaSi has no structured form for: the usual short text that follows the root. */
export const MUSICXML_KIND_TEXT: Readonly<Record<string, string>> = {
  'major-ninth': 'maj9',
  'minor-ninth': 'm9',
  'dominant-11th': '11',
  'dominant-13th': '13',
  'major-11th': 'maj11',
  'major-13th': 'maj13',
  'minor-11th': 'm11',
  'minor-13th': 'm13',
  'major-minor': 'm(maj7)',
  'augmented-seventh': 'aug7',
  'Neapolitan': 'N6',
  'Italian': 'It+6',
  'French': 'Fr+6',
  'German': 'Ger+6',
  pedal: 'ped',
  tristan: 'Tristan',
  'suspended-fourth-seventh': '7sus4',
};
