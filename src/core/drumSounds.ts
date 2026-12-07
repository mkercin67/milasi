// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Percussion sounds a part can be given (M24): the General MIDI percussion keys, a few pitched percussion programs, and
 * suggestions for the rhythm instruments of Turkish music. See docs/design/m24-percussion.md.
 *
 * The Turkish suggestions are a starting point chosen by name, not by ear: each is a plain key of the General MIDI kit, so
 * the user can try the neighbours in the list and keep the one that sounds right with the SoundFont in use.
 */

/** General MIDI percussion keys 35..81 and their standard names. */
export const GM_DRUM_KEYS: ReadonlyArray<{ key: number; name: string }> = [
  [35, 'Acoustic Bass Drum'], [36, 'Bass Drum 1'], [37, 'Side Stick'], [38, 'Acoustic Snare'], [39, 'Hand Clap'], [40, 'Electric Snare'],
  [41, 'Low Floor Tom'], [42, 'Closed Hi-Hat'], [43, 'High Floor Tom'], [44, 'Pedal Hi-Hat'], [45, 'Low Tom'], [46, 'Open Hi-Hat'],
  [47, 'Low-Mid Tom'], [48, 'Hi-Mid Tom'], [49, 'Crash Cymbal 1'], [50, 'High Tom'], [51, 'Ride Cymbal 1'], [52, 'Chinese Cymbal'],
  [53, 'Ride Bell'], [54, 'Tambourine'], [55, 'Splash Cymbal'], [56, 'Cowbell'], [57, 'Crash Cymbal 2'], [58, 'Vibraslap'],
  [59, 'Ride Cymbal 2'], [60, 'Hi Bongo'], [61, 'Low Bongo'], [62, 'Mute Hi Conga'], [63, 'Open Hi Conga'], [64, 'Low Conga'],
  [65, 'High Timbale'], [66, 'Low Timbale'], [67, 'High Agogo'], [68, 'Low Agogo'], [69, 'Cabasa'], [70, 'Maracas'],
  [71, 'Short Whistle'], [72, 'Long Whistle'], [73, 'Short Guiro'], [74, 'Long Guiro'], [75, 'Claves'], [76, 'Hi Wood Block'],
  [77, 'Low Wood Block'], [78, 'Mute Cuica'], [79, 'Open Cuica'], [80, 'Mute Triangle'], [81, 'Open Triangle'],
].map(([key, name]) => ({ key: key as number, name: name as string }));

/** Pitched percussion programs (General MIDI program numbers, 0-based) that suit a frame drum or a hand drum with a pitch. */
export const PITCHED_PERCUSSION_PROGRAMS: ReadonlyArray<{ program: number; name: string }> = [
  { program: 47, name: 'Timpani' },
  { program: 112, name: 'Tinkle Bell' },
  { program: 113, name: 'Agogo' },
  { program: 114, name: 'Steel Drums' },
  { program: 115, name: 'Woodblock' },
  { program: 116, name: 'Taiko Drum' },
  { program: 117, name: 'Melodic Tom' },
  { program: 118, name: 'Synth Drum' },
];

/** Suggestions for Turkish rhythm instruments: i18n id (`dialog.parts.turkish.<id>`) and the key to try first. */
export const TURKISH_DRUM_SUGGESTIONS: ReadonlyArray<{ id: string; key: number }> = [
  { id: 'tef', key: 54 }, // Tambourine: a frame drum with jingles
  { id: 'bendir', key: 41 }, // Low Floor Tom: a deep frame drum
  { id: 'darbukaDum', key: 64 }, // Low Conga: the deep stroke of the goblet drum
  { id: 'darbukaTek', key: 63 }, // Open Hi Conga: the high open stroke
  { id: 'darbukaKa', key: 62 }, // Mute Hi Conga: the dry stroke
  { id: 'def', key: 54 },
  { id: 'kudum', key: 61 }, // Low Bongo: the small kettle drums
];

/** The name of a General MIDI drum key ("Tambourine" for 54); other keys are named by their number. */
export function drumKeyName(key: number): string {
  return GM_DRUM_KEYS.find((entry) => key === entry.key)?.name ?? `Key ${key}`;
}

/** What the sound list of a part shows now: 'auto', a program 'p:N' or a drum key 'k:N'. */
export function partSoundChoice(part: { drumKey?: number; sound?: number }): string {
  if (part.drumKey !== undefined) return `k:${part.drumKey}`;
  if (part.sound !== undefined) return `p:${part.sound}`;
  return 'auto';
}
