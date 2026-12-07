// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The sound of a part (M13-3b): the timbre family of an instrument and the General MIDI program a part sounds with,
 * chosen automatically from the instrument and the name, or by the user (`Part.sound`). Pure; no audio here.
 */
import type { Part } from './model';

export type TimbreFamily = 'voice' | 'strings' | 'winds' | 'keyboard' | 'other';

export const TIMBRE_FAMILIES: readonly TimbreFamily[] = ['voice', 'strings', 'winds', 'keyboard', 'other'];

const VOICE = new Set(['voice', 'soprano', 'alto', 'tenor', 'bass', 'baritone', 'mezzo', 'choir', 'vocals']);
const STRINGS = new Set(['violin', 'viola', 'cello', 'contrabass', 'double bass', 'harp', 'guitar']);
const WINDS = new Set([
  'flute', 'piccolo', 'oboe', 'clarinet', 'bassoon', 'recorder', 'saxophone', 'horn', 'trumpet', 'trombone', 'tuba',
]);
const KEYBOARD = new Set(['piano', 'organ', 'harpsichord', 'keyboard', 'celesta']);

/** Total mapping: every instrument string belongs to exactly one family. */
export function timbreFamily(instrument: string): TimbreFamily {
  const key = instrument.trim().toLowerCase();
  if (VOICE.has(key)) return 'voice';
  if (STRINGS.has(key)) return 'strings';
  if (WINDS.has(key)) return 'winds';
  if (KEYBOARD.has(key)) return 'keyboard';
  return 'other';
}

/**
 * General MIDI programs by instrument name; see the design note. Keys are written without accents and in lower case.
 * Turkish names are included (M13-3b). A key of up to four letters must begin a word of the name ("ney" finds "Ney" and
 * "Neyzen" but not "Disney"); a longer key may be anywhere in the name.
 */
const PROGRAMS: Array<[string, number]> = [
  ['harpsichord', 6], ['piano', 0], ['piyano', 0], ['organ', 19], ['org', 19], ['guitar', 24], ['gitar', 24], ['violin', 40], ['keman', 40], ['viola', 41],
  ['viyola', 41], ['cello', 42], ['viyolonsel', 42], ['double bass', 43], ['contrabass', 43], ['kontrbas', 43], ['harp', 46], ['arp', 46],
  ['voice', 52], ['vokal', 52], ['ses', 52], ['koro', 52], ['trumpet', 56], ['trompet', 56], ['horn', 60], ['korno', 60], ['alto sax', 65], ['tenor sax', 66],
  ['oboe', 68], ['obua', 68], ['bassoon', 70], ['fagot', 70], ['clarinet', 71], ['klarnet', 71], ['piccolo', 72], ['pan flute', 75], ['recorder', 74],
  ['flute', 73], ['flut', 73], ['ney', 77], ['sitar', 104], ['baglama', 104], ['saz', 104], ['banjo', 105], ['shamisen', 106], ['koto', 107],
  ['kanun', 107], ['ud', 24], ['timpani', 47], ['timpany', 47],
];
const FAMILY_PROGRAM = { keyboard: 0, strings: 48, winds: 73, voice: 52, other: 0 } as const;

/** Lower case, without accents, Turkish letters turned into their plain Latin ones ("Bağlama" gives "baglama"). */
function plainName(text: string): string {
  return text
    .trim()
    .replace(/İ/g, 'i')
    .replace(/I/g, 'i')
    .toLowerCase()
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/-/g, ' ');
}

function nameHas(name: string, key: string): boolean {
  if (key.length > 4 || key.includes(' ')) return name.includes(key);
  return name.split(/[^a-z0-9]+/).some((word) => word.startsWith(key));
}

/** The program chosen from the instrument and the name of the part (what is used when no sound was chosen). */
export function autoProgram(part: Pick<Part, 'instrument' | 'name'>): number {
  const inst = plainName(part.instrument);
  const name = plainName(part.name);
  const exact = PROGRAMS.find(([k]) => k === inst);
  if (exact) return exact[1];
  const byName = PROGRAMS.find(([k]) => nameHas(name, k));
  if (byName) return byName[1];
  return FAMILY_PROGRAM[timbreFamily(inst)];
}

/** The General MIDI program a part sounds with: the one the user chose, otherwise the automatic one. */
export function gmProgram(part: Pick<Part, 'instrument' | 'name' | 'sound'>): number {
  return part.sound ?? autoProgram(part);
}

