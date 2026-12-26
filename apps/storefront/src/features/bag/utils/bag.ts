/** The limits of the server. */
const MAX_BAG_LINES = 100;
export const MAX_LINE_QUANTITY = 999;

export interface IBagItem {
  readonly productId: number;
  readonly quantity: number;
}

const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) > 0;

/** By hand: the header reads the bag on every page, which is no place for a schema library. */
const itemOf = (line: unknown): readonly IBagItem[] => {
  if (typeof line !== 'object' || line === null || !('productId' in line) || !('quantity' in line)) return [];
  const { productId, quantity } = line;
  return isCount(productId) && isCount(quantity) ? [{ productId, quantity }] : [];
};

/** One line for each product, in the order they were added. */
const merge = (items: readonly IBagItem[]): readonly IBagItem[] => {
  const quantities = new Map<number, number>();
  for (const { productId, quantity } of items)
    quantities.set(productId, Math.min(MAX_LINE_QUANTITY, (quantities.get(productId) ?? 0) + quantity));
  return [...quantities].slice(0, MAX_BAG_LINES).map(([productId, quantity]) => ({ productId, quantity }));
};

/** The bag this browser kept, also one of the shop before: names and prices always come from the server. */
export const parseBag = (text: string | null): readonly IBagItem[] => {
  if (text === null) return [];
  try {
    const lines: unknown = JSON.parse(text);
    return Array.isArray(lines) ? merge(lines.flatMap(itemOf)) : [];
  } catch {
    return [];
  }
};

export const addToBag = (items: readonly IBagItem[], added: readonly IBagItem[]): readonly IBagItem[] =>
  merge([...items, ...added]);

/** 0 takes the product out. */
export const setQuantity = (items: readonly IBagItem[], productId: number, quantity: number): readonly IBagItem[] =>
  quantity <= 0
    ? items.filter((item) => item.productId !== productId)
    : items.map((item) =>
        item.productId === productId ? { productId, quantity: Math.min(MAX_LINE_QUANTITY, quantity) } : item,
      );

/** What an order took goes; what was put in meanwhile, in another tab, stays. */
export const takeOutOfBag = (items: readonly IBagItem[], taken: readonly IBagItem[]): readonly IBagItem[] =>
  taken.reduce(
    (left, { productId, quantity }) =>
      setQuantity(left, productId, (left.find((item) => item.productId === productId)?.quantity ?? 0) - quantity),
    items,
  );

export const countOf = (items: readonly IBagItem[]): number =>
  items.reduce((count, { quantity }) => count + quantity, 0);
