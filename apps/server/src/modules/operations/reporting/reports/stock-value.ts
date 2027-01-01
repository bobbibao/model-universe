/** Goods of the shop itself that are on the shelf. */
export interface IStockedProduct {
  readonly id: number;
  readonly name: string;
  readonly stock: number;
  /** What these units were bought for, as far as somebody knows it. */
  readonly valueVnd: number;
  /** How many of them nobody knows the cost of. */
  readonly uncostedUnits: number;
  /** `null` when no receipt says when it came in. */
  readonly lastReceivedAt: Date | null;
}

const OLD_AFTER_MS = 90 * 86_400_000;
const OLDEST_PRODUCTS = 8;

/** What the goods on the shelf cost, and what lies there longest: a hint, not the value in the books. */
export const stockValue = (products: readonly IStockedProduct[], now: Date) => {
  const units = (items: readonly IStockedProduct[]) => items.reduce((total, { stock }) => total + stock, 0);
  const aging = products
    .flatMap(({ id, name, stock, lastReceivedAt }) => (lastReceivedAt ? { id, name, stock, lastReceivedAt } : []))
    .filter(({ lastReceivedAt }) => now.getTime() - lastReceivedAt.getTime() >= OLD_AFTER_MS)
    .sort((a, b) => a.lastReceivedAt.getTime() - b.lastReceivedAt.getTime() || a.id - b.id)
    .slice(0, OLDEST_PRODUCTS);
  return {
    asOf: now,
    units: units(products),
    referenceValueVnd: products.reduce((total, { valueVnd }) => total + valueVnd, 0),
    uncostedUnits: products.reduce((total, product) => total + product.uncostedUnits, 0),
    undatedUnits: units(products.filter(({ lastReceivedAt }) => lastReceivedAt === null)),
    aging,
  };
};
