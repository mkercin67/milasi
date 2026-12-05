// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Figured bass (M14): reading what the user types ("6 4", "#6", "7+", "b"), writing the canonical text, and the rule
 * for what may be stored. See docs/design/m14-pedal-figured-bass.md.
 */
import {
  FIGURE_ACCIDENTALS,
  FIGURE_MODIFIERS,
  MAX_FIGURES,
  MAX_FIGURE_NUMBER,
  type Figure,
  type FigureAccidental,
  type FiguredBass,
} from './model';

/** The result of reading typed figures: what was understood (absent when nothing was) and the parts that were not. */
interface ParsedFiguredBass {
  figuredBass?: FiguredBass;
  rejected: string[];
}

const ACCIDENTAL_SIGNS: ReadonlyArray<readonly [string, FigureAccidental]> = [
  ['##', 'double-sharp'],
  ['♯♯', 'double-sharp'],
  ['bb', 'double-flat'],
  ['♭♭', 'double-flat'],
  ['#', 'sharp'],
  ['♯', 'sharp'],
  ['b', 'flat'],
  ['♭', 'flat'],
  ['n', 'natural'],
  ['♮', 'natural'],
];

const ACCIDENTAL_TEXT: Record<FigureAccidental, string> = {
  sharp: '♯',
  flat: '♭',
  natural: '♮',
  'double-sharp': '♯♯',
  'double-flat': '♭♭',
};

/** Reads one figure ("6", "#", "b6", "7+", "6\\"); undefined when the text is not a figure. */
function parseFigure(token: string): Figure | undefined {
  let rest = token;
  let accidental: FigureAccidental | undefined;
  for (const [sign, value] of ACCIDENTAL_SIGNS) {
    if (rest.startsWith(sign)) {
      accidental = value;
      rest = rest.slice(sign.length);
      break;
    }
  }
  const match = /^(\d{1,2})?([+\\])?$/.exec(rest);
  if (!match) return undefined;
  const figure: Figure = {};
  if (match[1] !== undefined) {
    const n = Number(match[1]);
    if (n < 1 || n > MAX_FIGURE_NUMBER) return undefined;
    figure.number = n;
  }
  if (accidental) figure.accidental = accidental;
  if (match[2] === '+') figure.modifier = 'plus';
  if (match[2] === '\\') figure.modifier = 'slash';
  if (figure.number === undefined && figure.accidental === undefined) return undefined;
  return figure;
}

/**
 * Reads typed figures separated by spaces or slashes, top to bottom ("6 4", "#6/4/3"). Parts that are not figures, and
 * figures past the fourth, are listed in `rejected` and not kept.
 */
export function parseFiguredBass(input: string): ParsedFiguredBass {
  const figures: Figure[] = [];
  const rejected: string[] = [];
  for (const token of input.split(/[\s/]+/).filter((t) => t.length > 0)) {
    const figure = figures.length < MAX_FIGURES ? parseFigure(token) : undefined;
    if (figure) figures.push(figure);
    else rejected.push(token);
  }
  return figures.length > 0 ? { figuredBass: { figures }, rejected } : { rejected };
}

/** The canonical text of figured bass: figures top to bottom, separated by a space. */
export function formatFiguredBass(value: FiguredBass): string {
  return value.figures
    .map((f) => `${f.accidental ? ACCIDENTAL_TEXT[f.accidental] : ''}${f.number ?? ''}${f.modifier === 'plus' ? '+' : f.modifier === 'slash' ? '\\' : ''}`)
    .join(' ');
}

function isValidFigure(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false;
  const f = value as { number?: unknown; accidental?: unknown; modifier?: unknown };
  if (f.number !== undefined && !(Number.isInteger(f.number) && (f.number as number) >= 1 && (f.number as number) <= MAX_FIGURE_NUMBER)) return false;
  if (f.accidental !== undefined && !FIGURE_ACCIDENTALS.includes(f.accidental as FigureAccidental)) return false;
  if (f.modifier !== undefined && !FIGURE_MODIFIERS.includes(f.modifier as 'plus' | 'slash')) return false;
  return f.number !== undefined || f.accidental !== undefined;
}

/** True for figured bass that may be stored: one to four figures, each with a number or an accidental. */
export function isValidFiguredBass(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false;
  const figures = (value as { figures?: unknown }).figures;
  return Array.isArray(figures) && figures.length >= 1 && figures.length <= MAX_FIGURES && figures.every(isValidFigure);
}

/** The figures the dialog offers as buttons (M14-3). */
export const COMMON_FIGURES: readonly string[] = ['6', '6 4', '7', '♯', '♭', '4 3', '6 5'];
