import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  IReconciliation,
  IReconciliationRepository,
  PromotionFigures,
} from '../../../application/reconciliation/ports/reconciliation.repository.interface.js';
import { PromotionReconciliationModel } from './promotion-reconciliation.model.js';

const PROBLEMS = 100;

/** Reads, and never writes, orders, products and prices. */
@Injectable()
export class SequelizeReconciliationRepository implements IReconciliationRepository {
  constructor(private readonly sequelize: Sequelize) {}

  async listLatest(limit: number): Promise<IReconciliation[]> {
    const rows = await PromotionReconciliationModel.findAll({ order: [['day', 'DESC']], limit });
    return rows.map(({ id, day, report, problemCount, createdAt }) => ({
      id: id as number,
      day,
      report,
      problemCount,
      createdAt: createdAt as Date,
    }));
  }

  async has(day: string): Promise<boolean> {
    return (await PromotionReconciliationModel.count({ where: { day } })) > 0;
  }

  async collect(start: Date, end: Date): Promise<PromotionFigures> {
    const [orders, gained, balances, negativeProfitOrderIds, doubleEarnedOrderIds, changedPriceProductIds] =
      await Promise.all([
        this.figures<PromotionFigures['orders']>(
          `SELECT count(*) AS orders,
                  count(*) FILTER (WHERE status = 'CANCELLED') AS cancelled,
                  count(*) FILTER (WHERE benefit_snapshot->>'kind' = 'v6.2') AS "withBenefits",
                  count(*) FILTER (WHERE benefit_snapshot->>'status' = 'STACK_VALID') AS "stackValid",
                  count(*) FILTER (WHERE benefit_snapshot->>'status' = 'VOUCHER_ONLY_VALID') AS "voucherOnly",
                  sum((benefit_snapshot->'voucher'->>'discountVnd')::bigint) AS "voucherDiscountVnd",
                  sum((benefit_snapshot->'rank'->>'discountVnd')::bigint) AS "rankDiscountVnd",
                  sum(shipping_discount_vnd) AS "shippingDiscountVnd"
             FROM orders."order" WHERE created_at >= :start AND created_at < :end`,
          { start, end },
        ),
        this.figures<Pick<PromotionFigures['points'], 'earned' | 'reversed' | 'redeemed'>>(
          `SELECT sum(lifetime_delta) FILTER (WHERE kind = 'earn') AS earned,
                  sum(lifetime_delta) FILTER (WHERE kind = 'reverse') AS reversed,
                  -sum(balance_delta) FILTER (WHERE kind = 'redeem') AS redeemed
             FROM loyalty.loyalty_ledger WHERE created_at >= :start AND created_at < :end`,
          { start, end },
        ),
        this.figures<Pick<PromotionFigures['points'], 'availablePoints' | 'membersInDebt'>>(
          `SELECT sum(greatest(balance, 0)) AS "availablePoints", count(*) FILTER (WHERE balance < 0) AS "membersInDebt"
             FROM (SELECT sum(balance_delta) AS balance FROM loyalty.loyalty_ledger GROUP BY user_id) member`,
        ),
        this.ids(
          `SELECT id FROM orders."order"
            WHERE created_at >= :start AND created_at < :end AND status <> 'CANCELLED'
              AND jsonb_typeof(benefit_snapshot->'internal') = 'object'
              AND (benefit_snapshot->'internal'->>(CASE WHEN benefit_snapshot->>'status' = 'STACK_VALID'
                    THEN 'stackProfitVnd' ELSE 'plainProfitVnd' END))::bigint < 0`,
          { start, end },
        ),
        this.ids(
          `SELECT (details->>'orderId')::int AS id FROM loyalty.loyalty_ledger
            WHERE kind = 'earn' AND details->>'orderId' IS NOT NULL
            GROUP BY details->>'orderId' HAVING count(*) > 1`,
        ),
        this.ids(
          `SELECT product.id FROM products.product
             JOIN pricing.product_price_approval approval
               ON approval.product_id = product.id AND approval.status = 'APPROVED'
            WHERE product.partner_id IS NULL AND NOT product.is_archived
              AND approval.list_price_vnd <> product.price_vnd`,
        ),
      ]);
    return {
      orders,
      points: { ...gained, ...balances },
      problems: { negativeProfitOrderIds, doubleEarnedOrderIds, changedPriceProductIds },
    };
  }

  async add(
    { day, report, problemCount }: Pick<IReconciliation, 'day' | 'report' | 'problemCount'>,
    transaction: ITransaction,
  ): Promise<boolean> {
    const [row] = await PromotionReconciliationModel.bulkCreate([{ day, report, problemCount }], {
      ignoreDuplicates: true,
      returning: true,
      transaction: toSequelizeTransaction(transaction),
    });
    return Boolean(row?.id);
  }

  /** One row of numbers; nothing to add up is 0. */
  private async figures<T extends object>(query: string, replacements: Record<string, unknown> = {}): Promise<T> {
    const [row = {}] = await this.sequelize.query<Record<string, unknown>>(query, {
      replacements,
      type: QueryTypes.SELECT,
    });
    return Object.fromEntries(Object.entries(row).map(([name, value]) => [name, Number(value ?? 0)])) as T;
  }

  private async ids(query: string, replacements: Record<string, unknown> = {}): Promise<number[]> {
    const rows = await this.sequelize.query<{ id: number }>(`${query} ORDER BY 1 LIMIT ${PROBLEMS}`, {
      replacements,
      type: QueryTypes.SELECT,
    });
    return rows.map(({ id }) => id);
  }
}
