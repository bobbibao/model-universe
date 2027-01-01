export interface IPurchase {
  readonly name: string;
  readonly brandName: string;
  readonly itemType: 'new' | 'preowned';
  readonly quantity: number;
  readonly unitPriceVnd: number;
  /** The same for everything in one order. */
  readonly orderedAt: Date;
}

const DAY_MS = 86_400_000;
/** One order is no habit. */
const MIN_ORDERS = 2;
const MAX_NAMES = 5;
const GRADE = /(?<!\w)(MGEX|MGSD|PG|MG|RG|HG|EG|SD|FM)(?!\w)/i;

/** The names bought most often first. */
const mostBought = (names: readonly (readonly [name: string | undefined, quantity: number])[]): string[] => {
  const counts = new Map<string, number>();
  for (const [name, quantity] of names) if (name) counts.set(name, (counts.get(name) ?? 0) + quantity);
  return [...counts]
    .toSorted(([, a], [, b]) => b - a)
    .slice(0, MAX_NAMES)
    .map(([name]) => name);
};

/** How a customer usually buys, from their orders, or `null` while too little is known. */
export const habitsOf = (purchases: readonly IPurchase[]) => {
  const orderTimes = [...new Set(purchases.map(({ orderedAt }) => orderedAt.getTime()))].toSorted((a, b) => a - b);
  const [first, last] = [orderTimes[0], orderTimes.at(-1)];
  if (first === undefined || last === undefined || orderTimes.length < MIN_ORDERS) return null;
  // The middle half, so that one expensive kit does not count as the usual price.
  const prices = purchases.map(({ unitPriceVnd }) => unitPriceVnd).toSorted((a, b) => a - b);
  const priceAt = (share: number): number => prices[Math.round((prices.length - 1) * share)] ?? 0;
  const conditions = new Set(purchases.map(({ itemType }) => itemType));
  return {
    lines: mostBought(purchases.map(({ brandName, quantity }) => [brandName, quantity])),
    grades: mostBought(purchases.map(({ name, quantity }) => [GRADE.exec(name)?.[1]?.toUpperCase(), quantity])),
    priceBand: { minVnd: priceAt(0.25), maxVnd: priceAt(0.75) },
    condition:
      conditions.size > 1 ? ('both' as const) : conditions.has('new') ? ('new' as const) : ('preowned' as const),
    daysBetweenOrders: Math.round((last - first) / DAY_MS / (orderTimes.length - 1)),
    lastPurchaseAt: new Date(last),
  };
};
