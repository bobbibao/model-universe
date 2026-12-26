import { Injectable } from '@nestjs/common';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import { CategoriesService } from '../../../../../catalog/categories/index.js';
import { StockFacade } from '../../../../../catalog/inventory/index.js';
import { PricingFacade } from '../../../../../catalog/pricing/index.js';
import { ProductsFacade } from '../../../../../catalog/products/index.js';
import { LoyaltyFacade } from '../../../../../customers/loyalty/index.js';
import { MarketingFacade } from '../../../../../growth/marketing/index.js';
import type { IShopStateReader } from '../../../application/actions/ports/shop-state.reader.interface.js';
import { DAY_MS, PROMOTION_FREQUENCY_DAYS } from '../../../domain/actions/promotion.policy.js';

@Injectable()
export class SequelizeShopStateReader implements IShopStateReader {
  constructor(
    private readonly sequelize: Sequelize,
    private readonly products: ProductsFacade,
    private readonly categories: CategoriesService,
    private readonly stock: StockFacade,
    private readonly pricing: PricingFacade,
    private readonly loyalty: LoyaltyFacade,
    private readonly marketing: MarketingFacade,
  ) {}

  async serialize(transaction: ITransaction): Promise<void> {
    await this.sequelize.query(`SELECT pg_advisory_xact_lock(hashtext('agent_writes'))`, {
      transaction: toSequelizeTransaction(transaction),
    });
  }

  async readPromotions(code: string | null, now: Date, transaction: ITransaction) {
    const since = new Date(now.getTime() - (PROMOTION_FREQUENCY_DAYS + 1) * DAY_MS);
    // One connection: they run one after another.
    const catalog = await this.products.listCatalogued(transaction);
    const categories = await this.categories.byId(transaction);
    const receivedAt = await this.stock.lastReceivedAt(transaction);
    const discounts = await this.pricing.listDiscounts({ now, since }, transaction);
    const codes = await this.loyalty.listPromotionCodes(code, now, transaction);
    const skus = new Map(catalog.map(({ id, sku }) => [id, sku]));
    return {
      products: catalog
        .filter(({ isArchived }) => !isArchived)
        .map(({ id, sku, partnerId, categoryId, listPriceVnd, importPriceVnd, createdAt }) => ({
          ...{ id, sku, createdAt },
          isOfPartner: partnerId !== null,
          category: categories.get(categoryId ?? 0)?.slug ?? 'uncategorized',
          priceVnd: listPriceVnd,
          costVnd: importPriceVnd,
          lastReceivedAt: receivedAt.get(id) ?? null,
        })),
      discounts: discounts.map(({ productId, ...discount }) => ({ ...discount, sku: skus.get(productId) ?? '' })),
      coupons: codes.map(({ isRunning, isUsedUp, isOfAgent, percent, ...found }) => ({
        ...{ code: found.code, percent, isOfAgent },
        isUsable: isRunning && !isUsedUp,
      })),
      campaignRefs: await this.marketing.listCampaignRefs(transaction),
    };
  }
}
