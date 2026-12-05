// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Figured bass in MusicXML (M14-5): the `<figured-bass>` element written before the event it belongs to, and read back.
 *
 * Writing: each figure is `<prefix>` (accidental), `<figure-number>`, `<suffix>` (plus or backslash). Reading is
 * forgiving: whatever does not fit the model (a suffix accidental, a number past 15, a fifth figure, brackets, extend
 * lines) is dropped and the caller is told the figures were simplified. See docs/design/m14-pedal-figured-bass.md.
 */
import type { Figure, FigureAccidental, FiguredBass } from '../../core/model';
import { MAX_FIGURES, MAX_FIGURE_NUMBER } from '../../core/model';
import { isValidFiguredBass } from '../../core/figuredBass';
import { el, findChild, findChildren, leaf, textContent, type XmlElement } from '../xml/xml';

const ACCIDENTAL_TO_XML: Record<FigureAccidental, string> = {
  sharp: 'sharp',
  flat: 'flat',
  natural: 'natural',
  'double-sharp': 'double-sharp',
  'double-flat': 'flat-flat',
};

const XML_TO_ACCIDENTAL: Record<string, FigureAccidental> = {
  sharp: 'sharp',
  flat: 'flat',
  natural: 'natural',
  'double-sharp': 'double-sharp',
  'sharp-sharp': 'double-sharp',
  'flat-flat': 'double-flat',
};

/** `<figured-bass>` of an event; `duration` is the length of the event (the element does not move the position). */
export function figuredBassElement(value: FiguredBass, duration: number): XmlElement {
  return el(
    'figured-bass',
    {},
    ...value.figures.map((f: Figure) =>
      el(
        'figure',
        {},
        f.accidental ? leaf('prefix', ACCIDENTAL_TO_XML[f.accidental]) : undefined,
        f.number !== undefined ? leaf('figure-number', f.number) : undefined,
        f.modifier ? leaf('suffix', f.modifier === 'plus' ? 'plus' : 'backslash') : undefined
      )
    ),
    leaf('duration', duration)
  );
}

interface ReadFiguredBass {
  /** What the file says, as far as the model can hold it; absent when nothing usable was found. */
  figuredBass?: FiguredBass;
  /** True when something of the file was left out or changed. */
  simplified: boolean;
}

const text = (e: XmlElement | undefined): string => (e ? textContent(e).trim() : '');

/** Reads a `<figured-bass>` element. */
export function readFiguredBass(element: XmlElement): ReadFiguredBass {
  const figures: Figure[] = [];
  let simplified = false;
  const list = findChildren(element, 'figure');
  for (const fig of list) {
    if (figures.length >= MAX_FIGURES) {
      simplified = true;
      continue;
    }
    const figure: Figure = {};
    const prefix = text(findChild(fig, 'prefix'));
    const suffix = text(findChild(fig, 'suffix'));
    const numberText = text(findChild(fig, 'figure-number'));
    if (numberText !== '') {
      const n = Number(numberText);
      if (Number.isInteger(n) && n >= 1 && n <= MAX_FIGURE_NUMBER) figure.number = n;
      else simplified = true;
    }
    // a modifier or an accidental may stand before or after the number; the model keeps the accidental before it
    for (const [part, isSuffix] of [[prefix, false], [suffix, true]] as const) {
      if (part === '') continue;
      if (part === 'plus') figure.modifier = 'plus';
      else if (part === 'backslash' || part === 'slash') figure.modifier = 'slash';
      else if (XML_TO_ACCIDENTAL[part] && figure.accidental === undefined) {
        figure.accidental = XML_TO_ACCIDENTAL[part];
        // an accidental after the number is moved before it
        if (isSuffix) simplified = true;
      } else simplified = true;
    }
    if (findChild(fig, 'extend')) simplified = true;
    if (figure.number === undefined && figure.accidental === undefined) {
      if (numberText !== '' || prefix !== '' || suffix !== '') simplified = true;
      continue;
    }
    figures.push(figure);
  }
  const value: FiguredBass = { figures };
  return isValidFiguredBass(value) ? { figuredBass: value, simplified } : { simplified: simplified || list.length > 0 };
}
