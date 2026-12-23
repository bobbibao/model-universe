import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { type IPriceRepository, PRICE_REPOSITORY } from './application/ports/price.repository.interface.js';
import { type IPricedItem, type ISalePrice, salePrice } from './domain/sale-price.policy.js';
import { unitCostVnd } from './domain/unit-cost.js';

/** The only source of the price a customer pays: lists, carts and orders ask here, so they always agree. */
@Injectable()
export class PricingFacade {
  constructor(@Inject(PRICE_REPOSITORY) private readonly prices: IPriceRepository) {}

  /** By product id, for items of `ProductsFacade`. Pass the transaction when an order depends on the price. */
  async salePrices(
    items: readonly IPricedItem[],
    { transaction, now = new Date() }: { readonly transaction?: ITransaction; readonly now?: Date } = {},
  ): Promise<ReadonlyMap<number, ISalePrice>> {
    const discounts = await this.prices.runningDiscounts(
      items.map(({ id }) => id),
      now,
      transaction,
    );
    const discounted = items.filter(({ id }) => discounts.has(id));
    const costs = await this.unitCosts(discounted, transaction);
    return new Map(
      items.map((item) => [item.id, salePrice(item, costs.get(item.id) ?? 0, discounts.get(item.id) ?? [])]),
    );
  }

  /** By product id: the cost profit rules compute with. 0 means the shop does not know it. */
  async unitCosts(
    items: readonly Pick<IPricedItem, 'id' | 'importPriceVnd'>[],
    transaction?: ITransaction,
  ): Promise<ReadonlyMap<number, number>> {
    const profiles = await this.prices.approvedCosts(
      items.map(({ id }) => id),
      transaction,
    );
    return new Map(items.map(({ id, importPriceVnd }) => [id, unitCostVnd(importPriceVnd, profiles.get(id))]));
  }
}
