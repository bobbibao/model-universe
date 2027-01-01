import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';

/** What each check compares; `recordId` is an order, a hold, a transfer of payOS, a refund or a product. */
export const DIFFERENCE_KINDS = [
  'order_deposit',
  'order_collection',
  'order_refund',
  'hold_deposit',
  'unbooked_transfer',
  'unbooked_refund',
  'product_stock',
  'order_stock',
  'hold_stock',
] as const;
export type DifferenceKind = (typeof DIFFERENCE_KINDS)[number];

/** Two records of the shop that should say the same. Amounts are VND, stock is units. */
export interface IDifference {
  readonly kind: DifferenceKind;
  readonly recordId: number;
  /** For the stock of an order, which of its products. */
  readonly productId: number | null;
  readonly expected: number;
  readonly actual: number;
}

/** A page of work for one person; the next ones show once these are settled. */
const MAX_PER_KIND = 100;

// The stock ledger starts with the new shop: older orders and holds took their goods without a movement.
const LEDGER_START = '(SELECT min(created_at) FROM inventory.stock_movement)';

/** Each answers `record_id`, `product_id`, `expected` and `actual` for every record; equal ones are left out below. */
const CHECKS: Readonly<Record<DifferenceKind, string>> = {
  // The upfront money an order shows, and the transfers in the ledger. A refund does not lower it.
  order_deposit: `
    SELECT orders.id AS record_id, NULL::int AS product_id, orders.prepaid_vnd AS expected,
           coalesce(sum(entry.amount_vnd), 0) AS actual
      FROM orders."order" orders
      LEFT JOIN payments.order_prepayment entry ON entry.order_id = orders.id AND entry.kind IN ('receipt', 'topup')
     GROUP BY orders.id`,
  // A paid order has all its money, and only a paid one has the money of its delivery. Orders from before the shop
  // confirmed each collection have no record of it.
  order_collection: `
    SELECT orders.id AS record_id, NULL::int AS product_id,
           CASE orders.payment_status WHEN 'PAID' THEN orders.total_vnd ELSE orders.prepaid_vnd END AS expected,
           orders.prepaid_vnd + coalesce(receipt.amount_vnd, 0) AS actual
      FROM orders."order" orders
      LEFT JOIN payments.order_receipt receipt ON receipt.order_id = orders.id
     WHERE orders.requires_collection_confirmation OR receipt.id IS NOT NULL`,
  // More went back than came in.
  order_refund: `
    SELECT orders.id AS record_id, NULL::int AS product_id, orders.prepaid_vnd AS expected,
           greatest(orders.prepaid_vnd, sum(entry.amount_vnd)) AS actual
      FROM orders."order" orders
      JOIN payments.order_prepayment entry ON entry.order_id = orders.id AND entry.kind = 'refund'
     GROUP BY orders.id`,
  // Money that does not count for the hold is not in its deposit; what the bank took back lowers it.
  hold_deposit: `
    SELECT hold.id AS record_id, NULL::int AS product_id, hold.paid_vnd AS expected,
           coalesce(sum(CASE entry.kind WHEN 'receipt' THEN entry.amount_vnd WHEN 'reversal' THEN -entry.amount_vnd
                        END), 0) AS actual
      FROM reservations.reservation hold
      LEFT JOIN reservations.reservation_payment entry ON entry.reservation_id = hold.id
     GROUP BY hold.id`,
  // Money payOS confirmed, and what a ledger took of it: the rest belongs to the customer. Nothing records that staff
  // gave it back by hand, so it is shown for 30 days.
  unbooked_transfer: `
    WITH booked AS (
      SELECT upper(external_reference) AS reference, sum(amount_vnd) AS amount_vnd
        FROM payments.recorded_transfer GROUP BY 1)
    SELECT source.id AS record_id, NULL::int AS product_id, source.amount_vnd AS expected,
           coalesce(plain.amount_vnd, 0) + coalesce(prefixed.amount_vnd, 0) AS actual
      FROM payments.payment_source source
      LEFT JOIN booked plain ON plain.reference = upper(source.reference)
      LEFT JOIN booked prefixed ON prefixed.reference = 'PAYOS-' || upper(source.reference)
     WHERE source.created_at > now() - interval '30 days'`,
  // A refund that was paid out, and the ledger of what it refunds.
  unbooked_refund: `
    SELECT refund.id AS record_id, NULL::int AS product_id, refund.amount_vnd AS expected,
           coalesce(sum(entry.amount_vnd), 0) AS actual
      FROM refunds.money_operation refund
      LEFT JOIN payments.recorded_transfer entry
        ON upper(entry.external_reference) = upper(refund.provider_reference)
     WHERE refund.status = 'completed'
     GROUP BY refund.id`,
  // The stock of a product and what its last movement left. A movement that does not follow from the one before it is
  // a change somebody made past the ledger; the ledger cannot be corrected, so it is shown for 30 days.
  product_stock: `
    SELECT id AS record_id, NULL::int AS product_id, expected, actual FROM (
      SELECT DISTINCT ON (product.id) product.id, product.stock AS actual,
             last.stock_after - coalesce(gap.units, 0) AS expected
        FROM products.product product
        JOIN inventory.stock_movement last ON last.product_id = product.id
        LEFT JOIN (
          SELECT product_id, sum(stock_after - quantity_change - before) AS units FROM (
            SELECT product_id, stock_after, quantity_change, created_at,
                   lag(stock_after) OVER (PARTITION BY product_id ORDER BY id) AS before
              FROM inventory.stock_movement) step
           WHERE stock_after - quantity_change <> before AND created_at > now() - interval '30 days'
           GROUP BY product_id) gap ON gap.product_id = product.id
       ORDER BY product.id, last.id DESC) stock`,
  // An order took each of its products once, itself or as a hold; a cancelled one gave them back.
  order_stock: `
    SELECT line.order_id AS record_id, line.product_id, line.units AS expected, -coalesce(sum(moved.units), 0) AS actual
      FROM (
        SELECT orders.id AS order_id, item.product_id, hold.id AS hold_id,
               CASE orders.status WHEN 'CANCELLED' THEN 0 ELSE sum(item.quantity) END AS units
          FROM orders."order" orders
          JOIN orders.order_item item ON item.order_id = orders.id
          LEFT JOIN reservations.reservation hold ON hold.order_id = orders.id
         WHERE least(orders.created_at, hold.created_at) >= ${LEDGER_START}
         GROUP BY orders.id, item.product_id, hold.id) line
      LEFT JOIN LATERAL (
        SELECT quantity_change AS units FROM inventory.stock_movement movement
         WHERE movement.product_id = line.product_id
           AND ((movement.cause = 'order' AND movement.cause_id = line.order_id)
             OR (movement.cause = 'reservation' AND movement.cause_id = line.hold_id))) moved ON true
     GROUP BY line.order_id, line.product_id, line.units`,
  // A hold keeps its goods until it ends; one that became an order is checked with that order.
  hold_stock: `
    SELECT hold.id AS record_id, hold.product_id,
           CASE WHEN hold.inventory_allocated THEN hold.quantity ELSE 0 END AS expected,
           -coalesce(sum(movement.quantity_change), 0) AS actual
      FROM reservations.reservation hold
      LEFT JOIN inventory.stock_movement movement ON movement.cause = 'reservation' AND movement.cause_id = hold.id
     WHERE hold.order_id IS NULL AND hold.created_at >= ${LEDGER_START}
     GROUP BY hold.id`,
};

/** Reads the tables of several modules at once, and never changes them. */
@Injectable()
export class DifferenceFinder {
  constructor(private readonly sequelize: Sequelize) {}

  /** At most 100 of each kind, the oldest record first. */
  async find(): Promise<IDifference[]> {
    const found: IDifference[] = [];
    for (const kind of DIFFERENCE_KINDS) {
      // One statement sees one moment: a payment that commits meanwhile is in both records or in none.
      const rows = await this.sequelize.query<Omit<IDifference, 'kind'>>(
        `SELECT record_id AS "recordId", product_id AS "productId", expected::float8, actual::float8
           FROM (${CHECKS[kind]}) checked
          WHERE expected <> actual ORDER BY record_id, product_id LIMIT ${MAX_PER_KIND}`,
        { type: QueryTypes.SELECT },
      );
      found.push(...rows.map((row) => ({ kind, ...row })));
    }
    return found;
  }
}
