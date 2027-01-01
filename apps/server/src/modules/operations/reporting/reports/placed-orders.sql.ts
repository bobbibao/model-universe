/** An order counts from the day it was placed, unless it was cancelled. `sale` is `orders."order"`, `line` its items. */
export const LIVE = `sale.status <> 'CANCELLED'`;
export const inPeriod = (column: string): string => `${column} >= :startsAt AND ${column} < :endsAt`;
export const PLACED = `${LIVE} AND ${inPeriod('sale.created_at')}`;
/** The goods after the discount, without the delivery. */
export const NET = `sale.subtotal_vnd::float8 - sale.discount_vnd`;
/** The part of it one line carries, so products and categories add up to the orders. */
export const LINE_NET = `line.quantity * line.unit_price_vnd::float8 * (sale.subtotal_vnd - sale.discount_vnd)
  / nullif(sale.subtotal_vnd, 0)`;
export const SOLD_LINES = `orders.order_item line JOIN orders."order" sale ON sale.id = line.order_id`;

/** What marks a visit: looking at a product or a category, or searching. */
export const VISITS = `event_type IN ('product_view', 'category_view', 'search')`;

const wholeVnd = (sum: string) => `coalesce(round(sum(${sum})), 0)::float8`;
export const sumVnd = (amount: string, where?: string): string =>
  where === undefined ? wholeVnd(amount) : `coalesce(round(sum(${amount}) FILTER (WHERE ${where})), 0)::float8`;
export const count = (where?: string): string =>
  where === undefined ? 'count(*)::integer' : `count(*) FILTER (WHERE ${where})::integer`;

/** The number of the band a value falls in: 0 below the first edge. */
export const bandOf = (value: string, edges: readonly number[]): string =>
  `width_bucket((${value})::float8, ARRAY[${edges.join(', ')}]::float8[])`;
