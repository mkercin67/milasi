// SPDX-License-Identifier: GPL-3.0-or-later
import type { LayoutItem } from '../../layout/types';

/**
 * React keys for the items of one system. Layout ids are not always unique inside a system (every time signature
 * is called timesig-num-0 / timesig-den-0, for example). Equal keys make React mix up the elements when the layout
 * changes (zoom, re-wrap), so a repeated id gets its occurrence number appended: the first keeps its plain id.
 */
export function itemKeys(items: readonly LayoutItem[]): Map<LayoutItem, string> {
  const seen = new Map<string, number>();
  const keys = new Map<LayoutItem, string>();
  for (const item of items) {
    const n = seen.get(item.id) ?? 0;
    seen.set(item.id, n + 1);
    keys.set(item, n === 0 ? item.id : `${item.id}#${n}`);
  }
  return keys;
}
