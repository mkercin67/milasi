// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Chord symbols (M12): reading what the user types ("F#m7", "Bb/D"), writing the canonical text, and the rule for
 * what may be stored. See docs/design/m12-chords-fingering.md.
 *
 * A symbol the parser does not understand is kept as text (`{ text }`), so no file and no input loses a symbol.
 */
import { getKeySignatureAlter } from './pitch';
import {
  CHORD_KINDS,
  FINGERS,
  MAX_CHORD_TEXT_LENGTH,
  type ChordKind,
  type ChordRoot,
  type ChordSymbol,
  type Finger,
  type PitchStep,
} from './model';

const STEPS: readonly PitchStep[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];

/** What follows the root in the canonical text of each kind. */
const SUFFIX: Record<ChordKind, string> = {
  major: '',
  minor: 'm',
  dominant7: '7',
  major7: 'maj7',
  minor7: 'm7',
  diminished: 'dim',
  diminished7: 'dim7',
  'half-diminished': 'm7♭5',
  augmented: 'aug',
  sus4: 'sus4',
  sus2: 'sus2',
  major6: '6',
  minor6: 'm6',
  dominant9: '9',
  power: '5',
};

/** The text that follows the root in the canonical text of a chord kind ("m", "maj7", "m7♭5"). */
export function chordKindSuffix(kind: ChordKind): string {
  return SUFFIX[kind];
}

/** Spellings that contain a capital M (major), matched exactly. */
const EXACT: ReadonlyMap<string, ChordKind> = new Map<string, ChordKind>([
  ['M', 'major'],
  ['M7', 'major7'],
  ['Δ', 'major7'],
  ['Δ7', 'major7'],
  ['°', 'diminished'],
  ['°7', 'diminished7'],
  ['ø', 'half-diminished'],
  ['ø7', 'half-diminished'],
  ['+', 'augmented'],
  ['-', 'minor'],
  ['-7', 'minor7'],
  ['-6', 'minor6'],
  ['-7b5', 'half-diminished'],
  ['-7♭5', 'half-diminished'],
]);

/** Spellings matched after lower-casing the text (so "MAJ7" and "Maj7" work, but a capital M alone is major). */
const LOWER: ReadonlyMap<string, ChordKind> = new Map<string, ChordKind>([
  ['', 'major'],
  ['maj', 'major'],
  ['major', 'major'],
  ['m', 'minor'],
  ['min', 'minor'],
  ['minor', 'minor'],
  ['7', 'dominant7'],
  ['dom7', 'dominant7'],
  ['maj7', 'major7'],
  ['ma7', 'major7'],
  ['major7', 'major7'],
  ['m7', 'minor7'],
  ['min7', 'minor7'],
  ['minor7', 'minor7'],
  ['dim', 'diminished'],
  ['dim7', 'diminished7'],
  ['m7b5', 'half-diminished'],
  ['m7♭5', 'half-diminished'],
  ['min7b5', 'half-diminished'],
  ['aug', 'augmented'],
  ['sus', 'sus4'],
  ['sus4', 'sus4'],
  ['sus2', 'sus2'],
  ['6', 'major6'],
  ['m6', 'minor6'],
  ['min6', 'minor6'],
  ['9', 'dominant9'],
  ['5', 'power'],
]);

const ROOT = /^([A-G])([#♯b♭]?)/;

function alterOf(sign: string): number {
  return sign === '#' || sign === '♯' ? 1 : sign === 'b' || sign === '♭' ? -1 : 0;
}

function parseRoot(text: string): { root: ChordRoot; rest: string } | undefined {
  const m = ROOT.exec(text);
  if (!m) return undefined;
  return { root: { step: m[1] as PitchStep, alter: alterOf(m[2]) }, rest: text.slice(m[0].length) };
}

function cleanText(text: string): string {
  return Array.from(text.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').trim()).slice(0, MAX_CHORD_TEXT_LENGTH).join('').trim();
}

/**
 * Reads typed text as a chord symbol: a structured symbol when it is understood, the text form when it is not,
 * and undefined when nothing is left after trimming (the caller removes the symbol).
 */
export function parseChordSymbol(input: string): ChordSymbol | undefined {
  const text = cleanText(input);
  if (text === '') return undefined;
  const parsed = parseRoot(text);
  if (parsed) {
    const slash = parsed.rest.lastIndexOf('/');
    const qualityText = (slash >= 0 ? parsed.rest.slice(0, slash) : parsed.rest).trim();
    const bassText = slash >= 0 ? parsed.rest.slice(slash + 1).trim() : undefined;
    const kind = EXACT.get(qualityText) ?? (/^M\d*$/.test(qualityText) ? undefined : LOWER.get(qualityText.toLowerCase()));
    if (kind !== undefined) {
      if (bassText === undefined) return { root: parsed.root, kind };
      const bass = parseRoot(bassText);
      if (bass && bass.rest === '') return { root: parsed.root, kind, bass: bass.root };
    }
  }
  return { text };
}

function rootText(root: ChordRoot): string {
  return root.step + (root.alter > 0 ? '♯' : root.alter < 0 ? '♭' : '');
}

/** The canonical text of a symbol: "Dm", "Cmaj7", "Gm7♭5", "C/E"; the text form as it is. */
export function formatChordSymbol(symbol: ChordSymbol): string {
  if ('text' in symbol) return symbol.text;
  return rootText(symbol.root) + SUFFIX[symbol.kind] + (symbol.bass ? '/' + rootText(symbol.bass) : '');
}

function isValidRoot(r: unknown): r is ChordRoot {
  if (typeof r !== 'object' || r === null) return false;
  const root = r as Partial<ChordRoot>;
  return STEPS.includes(root.step as PitchStep) && Number.isInteger(root.alter) && (root.alter as number) >= -2 && (root.alter as number) <= 2;
}

/** True when `value` may be stored as the chord symbol of an event. */
export function isValidChordSymbol(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as { text?: unknown; root?: unknown; kind?: unknown; bass?: unknown };
  if (v.text !== undefined) {
    return typeof v.text === 'string' && v.text.length > 0 && v.text === v.text.trim() && !/[\u0000-\u001f\u007f\u2028\u2029]/.test(v.text) && Array.from(v.text).length <= MAX_CHORD_TEXT_LENGTH;
  }
  return isValidRoot(v.root) && CHORD_KINDS.includes(v.kind as ChordKind) && (v.bass === undefined || isValidRoot(v.bass));
}

/** True for a finger number that may be stored (0 to 5). */
export function isValidFinger(value: unknown): value is Finger {
  return FINGERS.includes(value as Finger);
}

/**
 * The chords the dialog offers for a key (M12-3): I, ii, iii, IV, V, V7 and vi of the major key with `keySig` sharps
 * (positive) or flats (negative), as typed text with ASCII accidentals ("Bb", "F#m").
 */
export function commonChordTexts(keySig: number): string[] {
  const tonic = (((keySig * 4) % 7) + 7) % 7;
  const name = (degree: number): string => {
    const step = STEPS[(tonic + degree) % 7];
    const alter = getKeySignatureAlter(step, keySig);
    return step + (alter > 0 ? '#' : alter < 0 ? 'b' : '');
  };
  return [name(0), name(1) + 'm', name(2) + 'm', name(3), name(4), name(4) + '7', name(5) + 'm'];
}
