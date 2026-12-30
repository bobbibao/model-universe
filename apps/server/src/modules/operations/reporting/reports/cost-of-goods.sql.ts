/**
 * What the units of `line`, an item of an order, were bought for: the stock sells the oldest first. NULL when it does not
 * know that of every unit, as for a partner's goods and for orders from before the lots.
 */
export const LOT_COST = `(
  SELECT CASE WHEN sum(used.quantity) = line.quantity AND bool_and(lot.unit_cost_vnd IS NOT NULL)
              THEN sum(used.quantity * lot.unit_cost_vnd::bigint) END::float8
    FROM inventory.stock_lot_use used JOIN inventory.stock_lot lot ON lot.id = used.lot_id
   WHERE used.cause = 'order' AND used.cause_id = line.order_id AND lot.product_id = line.product_id)`;

/** The same, with the price of the latest receipt of `product` where the lots do not say it. */
export const LINE_COST = `coalesce(${LOT_COST},
  CASE WHEN product.partner_id IS NULL AND product.import_price_vnd > 0
       THEN line.quantity * product.import_price_vnd::float8 END)`;

const onShelf = (answer: string): string => `(
  SELECT ${answer} FROM (
    SELECT coalesce(sum(units_left), 0) AS units, coalesce(sum(units_left * unit_cost_vnd::bigint), 0) AS cost_vnd,
           coalesce(sum(units_left) FILTER (WHERE unit_cost_vnd IS NULL), 0) AS uncosted
      FROM inventory.stock_lot WHERE product_id = product.id AND units_left > 0) lots)::float8`;
const OUTSIDE_LOTS = 'greatest(product.stock - lots.units, 0)';

/** What the units of `product`, goods of the shop, cost; units of no lot count with the price of the latest receipt. */
export const STOCK_VALUE = onShelf(`lots.cost_vnd + ${OUTSIDE_LOTS} * product.import_price_vnd::bigint`);
/** How many of them nobody knows the cost of. */
export const UNCOSTED_UNITS = onShelf(
  `lots.uncosted + CASE WHEN product.import_price_vnd > 0 THEN 0 ELSE ${OUTSIDE_LOTS} END`,
);
