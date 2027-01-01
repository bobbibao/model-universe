type Item = Readonly<Record<string, unknown>>;

interface IUnsettledList {
  readonly route: string;
  readonly list: string;
  /** What only the items of this list have, where another list of the answer has the same name. */
  readonly holds?: string;
  /** What the shop sorts by. The order of items with different values is still compared. */
  readonly sortedBy: readonly string[];
  /** The most items the shop sends; which of the equal items at the end make it into a full list is chance. */
  readonly limit?: number;
  /** What tells equal items apart in both shops; an id does not. */
  readonly name: (item: Item) => unknown;
}

/** The new server names the goods in the line itself. */
const goodsIn = (item: Item): Item => (item.product as Item | undefined) ?? item;

/**
 * Lists that the first shop sorts by one value only. PostgreSQL returns equal rows in any order, so two recordings of the
 * same shop already disagree about them.
 */
const UNSETTLED: readonly IUnsettledList[] = [
  { route: '/api/admin/analytics/report', list: 'provinces', sortedBy: ['value'], name: ({ label }) => label },
  {
    route: '/api/admin/analytics/report',
    list: 'interestMap',
    sortedBy: ['units', 'cartAdds', 'views'],
    limit: 40,
    name: ({ name }) => name,
  },
  {
    route: '/api/admin/finance/report',
    list: 'topProducts',
    sortedBy: ['quantity'],
    limit: 8,
    name: ({ name }) => name,
  },
  { route: '/api/admin/dashboard/top-products', list: '', sortedBy: ['quantity'], name: ({ name }) => name },
  { route: '/api/admin/dashboard/top-products', list: 'data', sortedBy: ['quantity'], name: ({ name }) => name },
  { route: '/api/reviews/pending', list: 'data', sortedBy: ['orderId'], name: ({ productName }) => productName },
  { route: '/api/reviews/pending', list: '', sortedBy: ['orderId'], name: ({ productName }) => productName },
  {
    route: '/api/admin/stock-imports',
    list: 'items',
    holds: 'quantity',
    sortedBy: [],
    name: (item) => goodsIn(item).sku,
  },
  {
    route: '/api/admin/stock-imports',
    list: 'data',
    sortedBy: ['createdAt'],
    limit: 10,
    name: ({ items }) => JSON.stringify((items as Item[]).map((item) => [goodsIn(item).sku, item.quantity])),
  },
  {
    route: '/api/admin/stock-imports',
    list: 'items',
    holds: 'items',
    sortedBy: ['createdAt'],
    limit: 10,
    name: ({ items }) => JSON.stringify((items as Item[]).map((item) => [goodsIn(item).sku, item.quantity])),
  },
];

const settle = (items: readonly Item[], { sortedBy, limit, name }: IUnsettledList): unknown[] => {
  const rankOf = (item: Item) => JSON.stringify(sortedBy.map((key) => item[key]));
  const settled = [...items].sort((a, b) =>
    rankOf(a) === rankOf(b) ? (String(name(a)) < String(name(b)) ? -1 : 1) : items.indexOf(a) - items.indexOf(b),
  );
  const last = settled.at(-1);
  if (items.length !== limit || !last) return settled;
  const certain = settled.filter((item) => rankOf(item) !== rankOf(last));
  return [...certain, `<${items.length - certain.length} of those with ${rankOf(last)}>`];
};

/** Puts the equal items of those lists in one order. */
export const settleTies = (value: unknown, path: string, key = ''): unknown => {
  if (Array.isArray(value)) {
    const known = UNSETTLED.find(
      ({ route, list, holds }) =>
        list === key &&
        path.startsWith(route) &&
        (holds === undefined || (value as Item[]).every((item) => holds in item)),
    );
    const items = value.map((item) => settleTies(item, path));
    return known ? settle(items as Item[], known) : items;
  }
  if (value !== null && typeof value === 'object')
    return Object.fromEntries(Object.entries(value).map(([name, item]) => [name, settleTies(item, path, name)]));
  return value;
};
