/** Goods of the shop itself that are on the shelf. */
export interface IStockedProduct {
  readonly id: number;
  readonly name: string;
  readonly stock: number;
  /** The latest price the shop paid; 0 when nobody knows it. */
  readonly importPriceVnd: number;
  /** `null` when no receipt says when it came in. */
  readonly lastReceivedAt: Date | null;
}

const OLD_AFTER_MS = 90 * 86_400_000;
const OLDEST_PRODUCTS = 8;

/** What the shelf is worth at the latest cost, and what lies there longest: a hint, not the value in the books. */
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
    referenceValueVnd: products.reduce((total, { stock, importPriceVnd }) => total + stock * importPriceVnd, 0),
    uncostedUnits: units(products.filter(({ importPriceVnd }) => importPriceVnd <= 0)),
    undatedUnits: units(products.filter(({ lastReceivedAt }) => lastReceivedAt === null)),
    aging,
  };
};
