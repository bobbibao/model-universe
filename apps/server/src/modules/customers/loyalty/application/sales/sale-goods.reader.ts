import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { PricingFacade } from '../../../../catalog/pricing/index.js';
import { type ISaleItem, ProductsFacade } from '../../../../catalog/products/index.js';
import type { ISaleGoods } from '../../domain/sale-campaign.policy.js';
import { type IShopRecords, SHOP_RECORDS } from '../coupons/shop-records.interface.js';

// A loose part has a sale price of its own.
const isAvailable = ({ kind, isSellable, stock, partnerId }: ISaleItem) =>
  kind === 'model' && isSellable && stock > 0 && partnerId === null;

const DAY_MS = 86_400_000;

export interface ISaleGoodsItem extends ISaleGoods {
  readonly item: ISaleItem;
}

/** The goods a sale campaign can take: the shop's own, for sale and in stock. */
@Injectable()
export class SaleGoodsReader {
  constructor(
    @Inject(SHOP_RECORDS) private readonly records: IShopRecords,
    private readonly products: ProductsFacade,
    private readonly pricing: PricingFacade,
  ) {}

  async stockedItems() {
    const stockedAt = await this.records.findStockedGoods();
    const items = await this.products.findSaleItems([...stockedAt.keys()]);
    return { items: [...items.values()].filter(isAvailable), stockedAt };
  }

  async list(now: Date): Promise<ISaleGoodsItem[]> {
    const { items, stockedAt } = await this.stockedItems();
    return this.toGoods(items, stockedAt, now);
  }

  /** Nobody else changes these products until the transaction ends. Throws when one cannot be on sale. */
  async lock(productIds: readonly number[], now: Date, transaction: ITransaction): Promise<ISaleGoodsItem[]> {
    const items = await this.products.lockSaleItems(productIds, transaction);
    const goods = await this.toGoods([...items.values()].filter(isAvailable), new Map(), now, transaction);
    if (goods.length !== productIds.length)
      throw new ConflictError('Some products are sold out, not for sale or of a partner.', {
        reason: 'SALE_PRODUCT_UNAVAILABLE',
      });
    return goods;
  }

  private async toGoods(
    goods: readonly ISaleItem[],
    stockedAt: ReadonlyMap<number, Date>,
    now: Date,
    transaction?: ITransaction,
  ): Promise<ISaleGoodsItem[]> {
    const costs = await this.pricing.unitCosts(goods, transaction);
    const prices = await this.pricing.salePrices(goods, { now, ...(transaction && { transaction }) });
    return goods.map((item) => ({
      item,
      productId: item.id,
      sku: item.sku,
      listPriceVnd: item.listPriceVnd,
      unitCostVnd: costs.get(item.id) ?? 0,
      stock: item.stock,
      ageDays: Math.max(0, Math.floor((now.getTime() - (stockedAt.get(item.id) ?? now).getTime()) / DAY_MS)),
      discountPercent: prices.get(item.id)?.discountPercent ?? 0,
    }));
  }
}
