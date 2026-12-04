// SPDX-License-Identifier: GPL-3.0-or-later
// M13-3c-6: the keys of a list with a search box are mapped in keymap.ts (no raw key checks elsewhere).
import { describe, expect, it } from 'vitest';
import { mapListNavigationKey } from '../../src/ui/keymap';

describe('M13-3c-6 list keys', () => {
  it('LK1: arrow keys move, Enter (also the numeric one) chooses, Escape closes, every other key is left to the search box', () => {
    expect(mapListNavigationKey({ code: 'ArrowDown' })).toBe('next');
    expect(mapListNavigationKey({ code: 'ArrowUp' })).toBe('previous');
    expect(mapListNavigationKey({ code: 'Enter' })).toBe('choose');
    expect(mapListNavigationKey({ code: 'NumpadEnter' })).toBe('choose');
    expect(mapListNavigationKey({ code: 'Escape' })).toBe('close');
    for (const code of ['KeyF', 'Space', 'Backspace', 'Tab', 'ArrowLeft', 'Digit5']) expect(mapListNavigationKey({ code })).toBeNull();
  });
});
