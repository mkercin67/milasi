// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Typeface of the texts (M26): with the setting `textFont: 'sans'` every text drawn in the serif face (tempo, marks, lyrics,
 * title block, note names) is drawn in a sans-serif face. The layout keeps its own (cached, shared) items, so the pass makes
 * copies; the same item stays one object in the system and in its staff.
 */
import type { LayoutItem, LayoutResult, LayoutSystem } from './types';

const SANS_FAMILY = '"Helvetica Neue", Helvetica, Arial, "Liberation Sans", sans-serif';

/** The result with the serif texts switched to the sans-serif face. */
export function applyTextFont(result: LayoutResult): LayoutResult {
  const seen = new Map<LayoutItem, LayoutItem>();
  const swap = (it: LayoutItem): LayoutItem => {
    if (it.kind !== 'text' || !it.fontFamily || !it.fontFamily.includes('Times')) return it;
    let copy = seen.get(it);
    if (!copy) {
      copy = { ...it, fontFamily: SANS_FAMILY };
      seen.set(it, copy);
    }
    return copy;
  };
  const systems: LayoutSystem[] = result.systems.map((sys) => ({
    ...sys,
    items: sys.items.map(swap),
    staves: sys.staves.map((st) => ({ ...st, items: st.items.map(swap) })),
  }));
  let memo: LayoutItem[] | null = null;
  return {
    width: result.width,
    height: result.height,
    systems,
    get items() {
      if (!memo) memo = systems.flatMap((s) => s.items);
      return memo;
    },
    score: result.score,
    appliedOverrides: result.appliedOverrides,
  };
}
