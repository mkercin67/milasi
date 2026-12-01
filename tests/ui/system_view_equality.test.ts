// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { itemKeys } from '../../src/ui/scoreView/itemKeys';
import { layoutScore } from '../../src/layout/layoutScore';
import { buildBreidenbachMeditationMm13to21 } from '../fixtures/breidenbachMeditationMm13to21';
import { systemViewPropsEqual } from '../../src/ui/scoreView/systemEquality';
import type { LayoutItem, LayoutSystem } from '../../src/layout/types';

function system(items: LayoutItem[]): LayoutSystem {
  return { index: 0, x: 0, y: 0, width: 70, height: 10, staves: [], items };
}
const label = (text: string): LayoutItem => ({
  id: 'note-name-e1',
  eventId: 'e1',
  kind: 'text',
  text,
  x: 5,
  y: 6,
});
const props = (s: LayoutSystem) => ({ system: s, staffSpacePx: 10 });

describe('SystemView memo comparator', () => {
  it('E1: same id and position but different text is NOT equal (note-name style switch repaints)', () => {
    expect(systemViewPropsEqual(props(system([label('Do')])), props(system([label('C')])))).toBe(false);
  });

  it('E2: identical content in new objects is equal (no needless repaint)', () => {
    expect(systemViewPropsEqual(props(system([label('Do')])), props(system([label('Do')])))).toBe(true);
  });

  it('E3: a changed line end is not equal', () => {
    const a: LayoutItem = { id: 's', kind: 'line', x: 1, y: 1, x2: 1, y2: 4 };
    const b: LayoutItem = { ...a, y2: 5 };
    expect(systemViewPropsEqual(props(system([a])), props(system([b])))).toBe(false);
  });
});

describe('SystemView React keys', () => {
  it('E4: every item of a system with several time signatures gets its own React key', () => {
    const layout = layoutScore(buildBreidenbachMeditationMm13to21(), { width: 75 });
    const items = layout.systems.flatMap((s) => s.items);
    // The layout really repeats ids (the reason for the keys) ...
    expect(new Set(items.map((i) => i.id)).size).toBeLessThan(items.length);
    // ... and the keys of each system are all different.
    for (const sys of layout.systems) {
      const keys = Array.from(itemKeys(sys.items).values());
      expect(new Set(keys).size).toBe(sys.items.length);
    }
  });

  it('E5: the first item with an id keeps the plain id, later ones are numbered', () => {
    const mk = (id: string): LayoutItem => ({ id, kind: 'glyph', glyph: 'timeSig4', x: 0, y: 0 });
    const a = mk('timesig-num-0');
    const b = mk('timesig-num-0');
    const keys = itemKeys([a, b]);
    expect(keys.get(a)).toBe('timesig-num-0');
    expect(keys.get(b)).toBe('timesig-num-0#1');
  });
});
