import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';

const MODULES = path.resolve(import.meta.dirname, '../src/modules');

/** They compare or add up the whole shop in one look. */
const READERS_OF_EVERYTHING = ['operations/reconciliation', 'operations/reporting'];

/** Ask the facade of the neighbour wherever there is one to ask, and add nothing here. */
const READS_OF_NEIGHBOURS: Readonly<Record<string, readonly string[]>> = {
  // Legacy intakes and one snapshot of lot allocations with order status and recorded unit price. Orders already imports inventory.
  'catalog/inventory': ['orders.order', 'orders.order_item', 'products.catalog_intake'],
  // Name, SKU, price and stock of loose parts, to search and sort them by together with their categories and models.
  'catalog/parts': ['products.product'],
  // Whether a product has a history, before it is deleted, and what the shelf cost the shop. All of them ask products already: a circle.
  'catalog/products': [
    'engagement.restock_subscription',
    'inventory.stock_import_item',
    'inventory.stock_lot',
    'inventory.stock_movement',
    'loyalty.loyalty_gift',
    'loyalty.loyalty_redemption',
    'orders.order_item',
    'reservations.reservation',
    'returns.return_event',
    'trade_in.buyback_request',
    'trade_in.pawn_contract',
  ],
  // What earns points: these ask loyalty already. And for the price of every cart, one query over three neighbours.
  'customers/loyalty': [
    'engagement.review',
    'identity.user',
    'inventory.stock_import_item',
    'orders.order',
    'payments.order_refund',
    // Historical claims match recorded money and waybills in one read. Shipping already depends on orders and loyalty.
    'payments.recorded_transfer',
    'pricing.product_price_approval',
    'products.product',
    'returns.return_request',
    'shipping.order_shipment',
  ],
  // The limits the owner set for the agent, whose gateway asks marketing already.
  'growth/marketing': ['agent_gateway.agent_setting'],
  // Which alerts are about work that is done: one query a minute over all of them, whatever module did it.
  'operations/notifications': [
    'engagement.contact_message',
    'loyalty.loyalty_claim',
    'marketplace.partner_guarantee_payment',
    'marketplace.partner_profile',
    'orders.order',
    'products.product',
    'refunds.money_operation',
    'reservations.reservation',
    'returns.return_request',
    'shipping.order_shipment',
    'trade_in.buyback_request',
    'trade_in.pawn_contract',
  ],
};

const files = globSync('*/*/**/*.ts', { cwd: MODULES }).map((file) => ({
  module: file.split(path.sep).slice(0, 2).join('/'),
  code: readFileSync(path.join(MODULES, file), 'utf8'),
}));

/** Every table with a model, and the module the model is in. */
const owners = new Map<string, string>(
  files.flatMap(({ module, code }) =>
    [...code.matchAll(/@Table\(\{\s*schema: '(\w+)',\s*tableName: '(\w+)'/g)].map(
      ([, schema, table]) => [`${schema}.${table}`, module] as const,
    ),
  ),
);
const schemas = [...new Set([...owners.keys()].map((table) => table.split('.')[0]!))];

/** One without a model belongs to the module its schema is named after. */
const isOwn = (table: string, module: string): boolean =>
  owners.has(table) ? owners.get(table) === module : module.endsWith(`/${table.split('.')[0]!.replaceAll('_', '-')}`);

/** In SQL, `schema.table` or `schema."table"`, of another module. */
const foreignTables = (after: string) =>
  files.flatMap(({ module, code }) =>
    [...code.matchAll(new RegExp(`${after}\\b(${schemas.join('|')})\\."?([a-z_]+)"?(?=[\\s,;)\`])`, 'gm'))]
      .map(([, schema, table]) => `${schema}.${table}`)
      .filter((table) => !isOwn(table, module))
      .map((table) => ({ module, table })),
  );

it('a module writes only its own tables', () => {
  expect(owners.size).toBeGreaterThan(80);
  expect(foreignTables('(?:INSERT INTO|UPDATE|DELETE FROM|TRUNCATE)\\s+')).toEqual([]);
});

it('a module asks the facade of a neighbour instead of reading its tables', () => {
  const found: Record<string, string[]> = {};
  for (const { module, table } of foreignTables(`(?:FROM\\s+|JOIN\\s+|^\\s*')`))
    if (!READERS_OF_EVERYTHING.includes(module)) found[module] = [...new Set([...(found[module] ?? []), table])].sort();
  expect(found).toEqual(READS_OF_NEIGHBOURS);
});
