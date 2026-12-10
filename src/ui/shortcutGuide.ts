// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Data behind the keyboard-shortcut guide (M31): the rows of the visual keyboard, the locale key of every action of the
 * key table, and the lookups the guide window needs. Everything is derived from getCompleteKeyTable(), so the guide
 * cannot drift from the real shortcuts.
 */
import { getCompleteKeyTable, getKeycapLabel, type EditorMode, type KeyTableEntry } from './keymap';

export const KEYBOARD_ROWS: string[][] = [
  ['Escape', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Backspace'],
  ['Tab', 'KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'BracketLeft', 'BracketRight'],
  ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Enter'],
  ['KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM', 'Period'],
  ['F1', 'Space', 'Home', 'End', 'Delete', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'ArrowRight'],
];

export const GUIDE_MODIFIERS = ['none', 'Shift', 'Ctrl', 'Ctrl+Shift'] as const;
export type GuideModifiers = (typeof GUIDE_MODIFIERS)[number];
export const GUIDE_MODES: EditorMode[] = ['select', 'input', 'position', 'lyrics'];

/** The locale key (without the `shortcut.act.` prefix) of a key-table action such as "set-duration: eighth". */
export function actionLabelKey(action: string): string {
  if (action.startsWith('nudge')) return 'nudge';
  return action.replace(': ', '.');
}

/** Every distinct label key of the key table (the locale files must have `shortcut.act.<key>` for each). */
export function allActionLabelKeys(): string[] {
  return [...new Set(getCompleteKeyTable().map((e) => actionLabelKey(e.action)))].sort();
}

/** The entries that work in a mode (the ones for all modes plus the mode's own). */
export function entriesForMode(mode: EditorMode): KeyTableEntry[] {
  return getCompleteKeyTable().filter((e) => e.mode === 'all' || e.mode === mode);
}

/** Whether a table code covers a physical key (the pitch range KeyC..KeyB covers the keys A to G). */
function codeCovers(entryCode: string, code: string): boolean {
  return entryCode === code || (entryCode === 'KeyC..KeyB' && /^Key[A-G]$/.test(code));
}

/** The entries of one key under the chosen modifiers in a mode (a mode's own entry wins over the one for all modes). */
export function entriesOfKey(code: string, modifiers: GuideModifiers, mode: EditorMode): KeyTableEntry[] {
  const found = entriesForMode(mode).filter((e) => codeCovers(e.code, code) && e.modifiers === modifiers);
  const own = found.filter((e) => e.mode === mode);
  return own.length > 0 ? own : found;
}

/** The text on a keycap for the current keyboard layout. */
export function keycapText(code: string): string {
  switch (code) {
    case 'Escape':
      return 'Esc';
    case 'Backspace':
      return '⌫';
    case 'ArrowLeft':
      return '←';
    case 'ArrowRight':
      return '→';
    case 'ArrowUp':
      return '↑';
    case 'ArrowDown':
      return '↓';
    case 'Space':
      return 'Space';
    default: {
      const label = getKeycapLabel(code);
      // When the browser cannot tell the keycap of the user's layout, the label is the code: show the US-style glyph
      if (label !== code) return label;
      if (code === 'BracketLeft') return '[';
      if (code === 'BracketRight') return ']';
      if (code === 'Period') return '.';
      if (code === 'Delete') return 'Del';
      return label;
    }
  }
}

/** A shortcut as typed, such as "Ctrl+Shift+F". */
export function chordText(entry: KeyTableEntry): string {
  const key = entry.code.includes('..') ? entry.key : keycapText(entry.code);
  return entry.modifiers === 'none' ? key : `${entry.modifiers}+${key}`;
}
