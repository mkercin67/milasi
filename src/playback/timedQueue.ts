// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * A queue of things to do at given times (M13). The sample synthesizer cannot schedule a note in the future, so the
 * engine keeps its events here and hands out the ones that are due. Equal times come out by priority (lower first),
 * then in the order they were added.
 */
export class TimedQueue<T> {
  private items: Array<{ at: number; priority: number; seq: number; item: T }> = [];
  private seq = 0;

  get size(): number {
    return this.items.length;
  }

  add(at: number, priority: number, item: T): void {
    this.items.push({ at, priority, seq: this.seq++, item });
  }

  /** Removes and returns what is due at `time` or earlier, in order. */
  takeDue(time: number): T[] {
    const due = this.items.filter((e) => e.at <= time + 1e-9);
    if (due.length === 0) return [];
    this.items = this.items.filter((e) => e.at > time + 1e-9);
    due.sort((a, b) => a.at - b.at || a.priority - b.priority || a.seq - b.seq);
    return due.map((e) => e.item);
  }

  /** Removes the entries for which `test` is true. */
  removeWhere(test: (item: T, at: number) => boolean): void {
    this.items = this.items.filter((e) => !test(e.item, e.at));
  }

  clear(): void {
    this.items = [];
  }
}
