import { Injectable } from '@nestjs/common';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { IPeriod } from '#common/domain/period.js';
import type { IReportedLine, IReportedOrder, IReportFacts } from '../reports/business-report.js';
import type {
  IBestCustomer,
  IBestProduct,
  IDistributions,
  IMonthlyFigures,
  IReportRecords,
  ISlice,
  IWaitingWork,
} from '../interfaces/report-records.interface.js';
import { LOT_COST, STOCK_VALUE, UNCOSTED_UNITS } from '../reports/cost-of-goods.sql.js';
import type { IStockedProduct } from '../reports/stock-value.js';

const inRange = (column: string) => `${column} >= :startsAt AND ${column} < :endsAt`;

// Where the next step is the shop's, not the customer's.
const WAITING_WORK = `
  SELECT (SELECT count(*)::int FROM returns.return_request
           WHERE status <> 'REJECTED'
             AND (evidence_due_at IS NULL OR evidence_due_at < now())
             AND (resolution_status IN ('accepted', 'rejected', 'pending')
                  OR (status = 'REQUESTED' AND resolution_status IS NULL))) AS returns,
         (SELECT count(*)::int FROM reservations.reservation
           WHERE status IN ('cancel_requested', 'delivery_requested')) AS holds,
         (SELECT count(*)::int FROM trade_in.buyback_request
           WHERE status IN ('submitted', 'inspecting', 'reinspection_requested', 'awaiting_payout', 'returning'))
           AS buybacks,
         (SELECT count(*)::int FROM trade_in.pawn_contract
           WHERE status IN ('submitted', 'accepted', 'contract_confirmed', 'in_custody', 'OVERDUE_REVIEW', 'repaid'))
           AS pawns,
         (SELECT count(*)::int FROM marketplace.partner_profile
           WHERE status = 'submitted' OR pending_bank_change IS NOT NULL) AS partners,
         (SELECT count(*)::int FROM products.product
           WHERE partner_id IS NOT NULL AND listing_status = 'review') AS "partnerListings",
         (SELECT count(*)::int FROM engagement.contact_message WHERE status = 'NEW') AS contacts,
         (SELECT count(*)::int FROM loyalty.loyalty_claim WHERE status IN ('submitted', 'checking')) AS "pointClaims",
         (SELECT count(DISTINCT product_id)::int FROM pricing.product_cost_profile WHERE status = 'DRAFT')
           AS "priceApprovals",
         (SELECT count(*)::int FROM admin_mcp.proposal WHERE state = 'open') AS "applicationProposals"`;

// The benefits are those the order was placed with; older orders only have the code of their coupon.
const ORDERS = `
  SELECT sale.id, sale.status, sale.created_at AS "createdAt", sale.delivered_at AS "deliveredAt",
         sale.subtotal_vnd AS "subtotalVnd", sale.discount_vnd AS "discountVnd",
         sale.shipping_fee_vnd AS "shippingFeeVnd", sale.shipping_discount_vnd AS "shippingDiscountVnd",
         sale.tax_vnd AS "taxVnd", sale.total_vnd AS "totalVnd",
         coalesce(sale.benefit_snapshot #>> '{voucher,couponCode}', sale.coupon_code) AS "couponCode",
         coalesce((sale.benefit_snapshot #>> '{voucher,discountVnd}')::float8, 0) AS "voucherVnd",
         coalesce((sale.benefit_snapshot #>> '{rank,discountVnd}')::float8, 0) AS "rankVnd",
         coalesce(sale.benefit_snapshot ->> 'scope' = 'shop_owned', false) AS "isFundedByShop",
         (SELECT coalesce(jsonb_agg(jsonb_build_object(
                   'id', line.id, 'productId', line.product_id, 'productName', line.product_name,
                   'quantity', line.quantity, 'unitPriceVnd', line.unit_price_vnd,
                   'listPriceVnd', line.model_snapshot -> 'financeListUnitVnd',
                   'partnerId', line.model_snapshot -> 'partnerId',
                   'stockCostVnd', ${LOT_COST}) ORDER BY line.id), '[]')
            FROM orders.order_item line WHERE line.order_id = sale.id) AS lines,
         (SELECT jsonb_build_object('costsReviewed', review.costs_reviewed, 'items', review.items)
            FROM finance.finance_order_review review WHERE review.order_id = sale.id
           ORDER BY review.version DESC LIMIT 1) AS review
    FROM orders."order" sale
   WHERE (${inRange('sale.delivered_at')}) OR (${inRange('sale.created_at')})
   ORDER BY sale.id`;

const REFUNDS = `
  SELECT refund.order_id AS "orderId", refund.created_at AS "createdAt",
         refund.merchandise_vnd AS "merchandiseVnd", refund.shipping_vnd AS "shippingVnd"
    FROM payments.order_refund refund JOIN orders."order" sale ON sale.id = refund.order_id
   WHERE sale.status = 'DELIVERED' AND ${inRange('refund.created_at')}`;

const CASH = `
  SELECT created_at AS "createdAt", amount_vnd::float8 AS "amountVnd"
    FROM payments.order_receipt WHERE ${inRange('created_at')}
  UNION ALL
  SELECT created_at, CASE WHEN kind = 'refund' THEN -amount_vnd ELSE amount_vnd END::float8
    FROM payments.order_prepayment WHERE ${inRange('created_at')}
  UNION ALL
  SELECT created_at, -(merchandise_vnd::float8 + shipping_vnd + tax_vnd)
    FROM payments.order_refund WHERE ${inRange('created_at')}
  UNION ALL
  SELECT created_at, CASE WHEN kind IN ('refund', 'reversal') THEN -amount_vnd ELSE amount_vnd END::float8
    FROM reservations.reservation_payment
   WHERE kind IN ('receipt', 'unallocated_receipt', 'refund', 'reversal') AND ${inRange('created_at')}`;

const RESTOCKS = `
  SELECT returned.restocked_at AS "restockedAt", returned.quantity,
         coalesce(
           (SELECT returned.quantity * (cost ->> 'unitCostVnd')::float8 FROM jsonb_array_elements(review.items) cost
             WHERE (cost ->> 'orderItemId')::integer = line.id),
           (SELECT CASE WHEN -sum(used.quantity) = returned.quantity AND bool_and(lot.unit_cost_vnd IS NOT NULL)
                        THEN -sum(used.quantity * lot.unit_cost_vnd::bigint) END::float8
              FROM inventory.stock_lot_use used JOIN inventory.stock_lot lot ON lot.id = used.lot_id
             WHERE used.cause = 'return_item' AND used.cause_id = returned.id)
         ) AS "costVnd"
    FROM returns.return_item returned
    JOIN orders.order_item line ON line.id = returned.order_item_id
    LEFT JOIN LATERAL (
      SELECT items FROM finance.finance_order_review WHERE order_id = line.order_id ORDER BY version DESC LIMIT 1
    ) review ON true
   WHERE ${inRange('returned.restocked_at')}`;

const EXPENSES = `
  SELECT incurred_at AS "incurredAt", category_snapshot AS category, amount_vnd::float8 AS "amountVnd"
    FROM finance.finance_expense WHERE ${inRange('incurred_at')}`;

// Goods come in with a receipt, as a unit of a customer, or in the intakes of the shop before the stock ledger.
const STOCK = `
  SELECT product.id, product.name, product.stock, ${STOCK_VALUE} AS "valueVnd",
         ${UNCOSTED_UNITS} AS "uncostedUnits",
         greatest(
           (SELECT max(created_at) FROM products.catalog_intake
             WHERE product_id = product.id AND source_type <> 'stock_adjustment'),
           (SELECT max(receipt.created_at) FROM inventory.stock_import_item item
              JOIN inventory.stock_import receipt ON receipt.id = item.stock_import_id
             WHERE item.product_id = product.id),
           (SELECT max(created_at) FROM inventory.stock_movement
             WHERE product_id = product.id AND cause IN ('buyback', 'buyback_trade', 'pawn') AND quantity_change > 0)
         ) AS "lastReceivedAt"
    FROM products.product product
   WHERE NOT product.is_archived AND product.partner_id IS NULL AND product.stock > 0
   ORDER BY product.id`;

const MONTHS = `
  WITH month AS (
    SELECT key, to_date(key, 'YYYY-MM')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh' AS starts_at,
           (to_date(key, 'YYYY-MM') + interval '1 month') AT TIME ZONE 'Asia/Ho_Chi_Minh' AS ends_at
      FROM unnest(ARRAY[:months]) AS key
  )
  SELECT month.key AS month, sales.*, customers.*, imports.*
    FROM month
    CROSS JOIN LATERAL (
      SELECT count(*)::integer AS orders, coalesce(sum(total_vnd), 0)::float8 AS "revenueVnd",
             coalesce(sum(discount_vnd), 0)::float8 AS "discountVnd"
        FROM orders."order"
       WHERE status <> 'CANCELLED' AND created_at >= month.starts_at AND created_at < month.ends_at) sales
    CROSS JOIN LATERAL (
      SELECT count(*)::integer AS "newCustomers" FROM identity."user"
       WHERE role = 'USER' AND created_at >= month.starts_at AND created_at < month.ends_at) customers
    CROSS JOIN LATERAL (
      SELECT coalesce(sum(total_cost_vnd), 0)::float8 AS "importCostVnd" FROM inventory.stock_import
       WHERE created_at >= month.starts_at AND created_at < month.ends_at) imports
   ORDER BY month.key`;

interface IOrderRow extends Omit<IReportedOrder, 'review' | 'lines'> {
  readonly lines: readonly IReportedLine[];
  readonly review: {
    readonly costsReviewed: boolean;
    readonly items: readonly { readonly orderItemId: number; readonly unitCostVnd: number | null }[];
  } | null;
}

const toReportedOrder = ({ review, ...order }: IOrderRow): IReportedOrder => ({
  ...order,
  review: review && {
    isComplete: review.costsReviewed,
    unitCostsVnd: new Map(
      review.items.flatMap(({ orderItemId, unitCostVnd }) =>
        unitCostVnd === null ? [] : [[orderItemId, unitCostVnd]],
      ),
    ),
  },
});

/** Reads, and never writes, the tables of orders, payments, returns, holds, finance, products, stock and accounts. */
@Injectable()
export class ReportRecords implements IReportRecords {
  constructor(private readonly sequelize: Sequelize) {}

  readFacts({ startsAt, endsAt }: Pick<IPeriod, 'startsAt' | 'endsAt'>) {
    const isolationLevel = Transaction.ISOLATION_LEVELS.REPEATABLE_READ;
    return this.sequelize.transaction({ isolationLevel, readOnly: true }, async (transaction) => {
      const read = <T extends object>(query: string) => this.select<T>(query, { startsAt, endsAt }, transaction);
      const orders = await read<IOrderRow>(ORDERS);
      const facts: IReportFacts = {
        orders: orders.map(toReportedOrder),
        refunds: await read<IReportFacts['refunds'][number]>(REFUNDS),
        cash: await read<IReportFacts['cash'][number]>(CASH),
        restocks: await read<IReportFacts['restocks'][number]>(RESTOCKS),
        expenses: await read<IReportFacts['expenses'][number]>(EXPENSES),
      };
      return { facts, stock: await read<IStockedProduct>(STOCK) };
    });
  }

  listMonths(months: readonly string[]): Promise<IMonthlyFigures[]> {
    return this.select<IMonthlyFigures>(MONTHS, { months });
  }

  listBestProducts(limit: number): Promise<IBestProduct[]> {
    return this.select<IBestProduct>(
      `SELECT line.product_id AS "productId", max(line.product_name) AS name, sum(line.quantity)::float8 AS quantity,
              sum(line.quantity * line.unit_price_vnd::float8) AS "revenueVnd"
         FROM orders.order_item line JOIN orders."order" sale ON sale.id = line.order_id
        WHERE sale.status <> 'CANCELLED'
        GROUP BY line.product_id ORDER BY quantity DESC, "revenueVnd" DESC, line.product_id LIMIT :limit`,
      { limit },
    );
  }

  listBestCustomers(limit: number): Promise<IBestCustomer[]> {
    return this.select<IBestCustomer>(
      `SELECT customer.id AS "userId", trim(concat(customer.last_name, ' ', customer.first_name)) AS name,
              customer.email, count(*)::integer AS orders, sum(sale.total_vnd)::float8 AS "spentVnd"
         FROM orders."order" sale JOIN identity."user" customer ON customer.id = sale.user_id
        WHERE sale.status <> 'CANCELLED'
        GROUP BY customer.id ORDER BY "spentVnd" DESC, customer.id LIMIT :limit`,
      { limit },
    );
  }

  async readDistributions(): Promise<IDistributions> {
    const [orderStatus, categoryShare, [stockAvailability], userRoles] = await Promise.all([
      this.select<ISlice>(
        `SELECT status AS label, count(*)::integer AS value FROM orders."order" GROUP BY status ORDER BY status`,
      ),
      this.select<ISlice>(
        `SELECT category.name AS label, count(*)::integer AS value
           FROM categories.category category
           JOIN products.product product ON product.category_id = category.id AND NOT product.is_archived
          GROUP BY category.id ORDER BY value DESC, category.id`,
      ),
      this.select<IDistributions['stockAvailability']>(
        `SELECT count(*) FILTER (WHERE stock > 0)::integer AS "inStock",
                count(*) FILTER (WHERE stock = 0)::integer AS "outOfStock"
           FROM products.product WHERE NOT is_archived`,
      ),
      this.select<ISlice>(
        `SELECT role AS label, count(*)::integer AS value FROM identity."user" GROUP BY role ORDER BY role`,
      ),
    ]);
    return {
      orderStatus,
      categoryShare,
      stockAvailability: stockAvailability ?? { inStock: 0, outOfStock: 0 },
      userRoles,
    };
  }

  async countWaitingWork(): Promise<IWaitingWork> {
    const [work] = await this.select<IWaitingWork>(WAITING_WORK);
    if (!work) throw new Error('The counts of the waiting work are missing.');
    return work;
  }

  private select<T extends object>(
    query: string,
    replacements: Record<string, unknown> = {},
    transaction: Transaction | null = null,
  ): Promise<T[]> {
    return this.sequelize.query<T>(query, { replacements, type: QueryTypes.SELECT, transaction });
  }
}
