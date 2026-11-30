// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Text marks, rehearsal marks and bowing (M10): the rules for what is a valid mark and the clean-up that every
 * entry path (the dialogs, the importers) applies before a mark reaches the score. See docs/design/m10-text-marks.md.
 */
import {
  MAX_REHEARSAL_LENGTH,
  MAX_TEXT_MARK_LENGTH,
  MAX_TEXT_MARKS,
  TEXT_MARK_STYLES,
  type TextMark,
  type TextMarkStyle,
} from './model';

const LINE_BREAK = /[\r\n\u2028\u2029]/;
const CONTROL = /[\u0000-\u001f\u007f]/g;

/** One line of text with no control characters, trimmed and cut to `max` characters ('' when nothing is left). */
function cleanLine(text: unknown, max: number): string {
  if (typeof text !== 'string') return '';
  return Array.from(text.replace(/[\r\n\u2028\u2029]+/g, ' ').replace(CONTROL, '').trim()).slice(0, max).join('').trim();
}

/** True for a rehearsal mark that may be stored: one line, 1 to MAX_REHEARSAL_LENGTH characters, no edge spaces. */
export function isValidRehearsalText(text: unknown): boolean {
  return typeof text === 'string' && text.length > 0 && text === text.trim() && !LINE_BREAK.test(text) && Array.from(text).length <= MAX_REHEARSAL_LENGTH;
}

/** The rehearsal mark to store for what the user typed, or undefined when nothing is left of it. */
export function normalizeRehearsal(text: unknown): string | undefined {
  const clean = cleanLine(text, MAX_REHEARSAL_LENGTH);
  return clean === '' ? undefined : clean;
}

function isValidTextMark(m: unknown): m is TextMark {
  if (typeof m !== 'object' || m === null) return false;
  const t = m as Partial<TextMark>;
  return (
    typeof t.text === 'string' &&
    t.text.length > 0 &&
    t.text === t.text.trim() &&
    !LINE_BREAK.test(t.text) &&
    Array.from(t.text).length <= MAX_TEXT_MARK_LENGTH &&
    TEXT_MARK_STYLES.includes(t.style as TextMarkStyle) &&
    (t.placement === 'above' || t.placement === 'below')
  );
}

/** True when `value` is a list of at most MAX_TEXT_MARKS valid text marks (an empty list is not stored, so it is invalid). */
export function textMarksAreValid(value: unknown): boolean {
  return Array.isArray(value) && value.length > 0 && value.length <= MAX_TEXT_MARKS && value.every(isValidTextMark);
}

/**
 * The text marks to store for what the user (or a file) gave: texts cleaned to one line and cut at the limit, empty ones
 * dropped, unknown styles read as 'expression', unknown placements as 'above', at most MAX_TEXT_MARKS kept.
 * Returns undefined when no mark is left.
 */
export function normalizeTextMarks(marks: ReadonlyArray<Partial<TextMark>> | undefined): TextMark[] | undefined {
  if (!marks) return undefined;
  const out: TextMark[] = [];
  for (const m of marks) {
    const text = cleanLine(m?.text, MAX_TEXT_MARK_LENGTH);
    if (text === '') continue;
    out.push({
      text,
      style: TEXT_MARK_STYLES.includes(m.style as TextMarkStyle) ? (m.style as TextMarkStyle) : 'expression',
      placement: m.placement === 'below' ? 'below' : 'above',
    });
    if (out.length === MAX_TEXT_MARKS) break;
  }
  return out.length > 0 ? out : undefined;
}

/** Expressions offered by the text dialog (M10-3); `style` is what the dialog sets when one is picked. */
export const COMMON_TEXT_EXPRESSIONS: ReadonlyArray<{ text: string; style: TextMarkStyle }> = [
  { text: 'dolce', style: 'expression' },
  { text: 'espr.', style: 'expression' },
  { text: 'cantabile', style: 'expression' },
  { text: 'legato', style: 'expression' },
  { text: 'pizz.', style: 'technique' },
  { text: 'arco', style: 'technique' },
  { text: 'rit.', style: 'expression' },
  { text: 'a tempo', style: 'expression' },
  { text: 'poco a poco cresc.', style: 'expression' },
  { text: 'poco a poco dim.', style: 'expression' },
];

/**
 * The rehearsal mark the dialog suggests for an empty box: the one after the last mark of the score
 * (A to B, Z to AA, 3 to 4); 'A' when the score has none or the last one is a name.
 */
export function nextRehearsalSuggestion(measures: ReadonlyArray<{ rehearsal?: string }>): string {
  let last: string | undefined;
  for (const m of measures) if (m.rehearsal) last = m.rehearsal;
  if (last === undefined) return 'A';
  if (/^[A-Z]$/.test(last)) return last === 'Z' ? 'AA' : String.fromCharCode(last.charCodeAt(0) + 1);
  if (/^\d{1,6}$/.test(last)) return String(Number(last) + 1);
  return 'A';
}

/**
 * The text dialog's draft after its form is submitted: the entered mark replaces the one at `editIndex`, or is
 * appended (when fewer than MAX_TEXT_MARKS exist). An empty form leaves the draft as it is.
 */
export function applyTextMarkForm(
  marks: ReadonlyArray<TextMark>,
  editIndex: number | null,
  form: { text: string; style: TextMarkStyle; placement: 'above' | 'below' }
): TextMark[] {
  const entered = normalizeTextMarks([form]);
  if (!entered) return [...marks];
  if (editIndex !== null && editIndex >= 0 && editIndex < marks.length) return marks.map((m, i) => (i === editIndex ? entered[0] : m));
  return marks.length < MAX_TEXT_MARKS ? [...marks, entered[0]] : [...marks];
}
