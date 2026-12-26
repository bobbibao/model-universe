/**
 * Phones with iOS 15 and Chrome before 110 open the shop too (see `browserslist`), and they lack the newer functions of
 * arrays that the pages and their libraries use. This file runs before everything else.
 */
const MISSING: Partial<Record<keyof unknown[], unknown>> = {
  toSorted<Item>(this: readonly Item[], compare?: (one: Item, other: Item) => number): Item[] {
    return [...this].sort(compare);
  },
  toReversed<Item>(this: readonly Item[]): Item[] {
    return [...this].reverse();
  },
  findLast<Item>(this: readonly Item[], isWanted: (item: Item, index: number) => boolean): Item | undefined {
    for (let index = this.length - 1; index >= 0; index -= 1) {
      const item = this[index] as Item;
      if (isWanted(item, index)) return item;
    }
    return undefined;
  },
  findLastIndex<Item>(this: readonly Item[], isWanted: (item: Item, index: number) => boolean): number {
    for (let index = this.length - 1; index >= 0; index -= 1) {
      if (isWanted(this[index] as Item, index)) return index;
    }
    return -1;
  },
};

for (const [name, value] of Object.entries(MISSING)) {
  if (!(name in Array.prototype)) {
    Object.defineProperty(Array.prototype, name, { value, writable: true, configurable: true });
  }
}
