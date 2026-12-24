import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IShopStateReader } from '../../application/ports/shop-state.reader.interface.js';
import { type IPromotionState, PROMOTION_FREQUENCY_DAYS } from '../../domain/promotion.policy.js';

type StateOf<TPart extends 'products' | 'discounts' | 'coupons'> = IPromotionState[TPart][number];

const PRODUCTS = `
  SELECT product.id, product.sku, product.partner_id IS NOT NULL AS "isOfPartner",
         coalesce(category.slug, 'uncategorized') AS category, product.price_vnd AS "priceVnd",
         product.import_price_vnd AS "costVnd", product.created_at AS "createdAt",
         (SELECT max(receipt.created_at) FROM inventory.stock_import_item item
            JOIN inventory.stock_import receipt ON receipt.id = item.stock_import_id
           WHERE item.product_id = product.id) AS "lastReceivedAt"
    FROM products.product product
    LEFT JOIN categories.category category ON category.id = product.category_id
   WHERE NOT product.is_archived
   ORDER BY product.id`;

const DISCOUNTS = `
  SELECT product.sku, discount.percent, discount.agent_action_id AS "agentActionId", discount.starts_at AS "startsAt",
         discount.ends_at AS "endsAt", discount.revoked_at IS NOT NULL AS "isEnded"
    FROM pricing.product_discount discount
    JOIN products.product product ON product.id = discount.product_id
   WHERE discount.ends_at > :now OR discount.starts_at > :since`;

const COUPONS = `
  SELECT * FROM (
    SELECT code, discount_percent AS percent, source = 'agent' AS "isOfAgent",
           (is_active AND start_date <= :now AND expiration_date > :now
             AND (usage_limit IS NULL OR usage_count < usage_limit)) AS "isUsable"
      FROM loyalty.coupon) coupon
   WHERE "isUsable" OR "isOfAgent" OR code = :code`;

@Injectable()
export class SequelizeShopStateReader implements IShopStateReader {
  constructor(private readonly sequelize: Sequelize) {}

  async serialize(transaction: ITransaction): Promise<void> {
    await this.sequelize.query(`SELECT pg_advisory_xact_lock(hashtext('agent_writes'))`, {
      transaction: toSequelizeTransaction(transaction),
    });
  }

  async readPromotions(code: string | null, now: Date, transaction: ITransaction) {
    const since = new Date(now.getTime() - (PROMOTION_FREQUENCY_DAYS + 1) * 86_400_000);
    // One connection: they run one after another.
    const select = <TRow extends object>(sql: string) =>
      this.sequelize.query<TRow>(sql, {
        type: QueryTypes.SELECT,
        replacements: { now, since, code },
        transaction: toSequelizeTransaction(transaction),
      });
    const products = await select<StateOf<'products'>>(PRODUCTS);
    const discounts = await select<StateOf<'discounts'>>(DISCOUNTS);
    const coupons = await select<StateOf<'coupons'>>(COUPONS);
    const campaigns = await select<{ readonly ref: string }>('SELECT ref FROM marketing.marketing_campaign');
    return { products, discounts, coupons, campaignRefs: new Set(campaigns.map(({ ref }) => ref)) };
  }
}
