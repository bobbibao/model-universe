import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ProductsFacade } from '../products/index.js';
import { type IPriceRepository, PRICE_REPOSITORY } from './application/ports/price.repository.interface.js';
import {
  assertDiscounts,
  type ICampaignDiscounts,
  type IPricedItem,
  type ISalePrice,
  salePrice,
} from './domain/sale-price.policy.js';
import { unitCostVnd } from './domain/unit-cost.js';

/** The only source of the price a customer pays: lists, carts and orders ask here, so they always agree. */
@Injectable()
export class PricingFacade implements OnModuleInit {
  constructor(
    @Inject(PRICE_REPOSITORY) private readonly prices: IPriceRepository,
    private readonly products: ProductsFacade,
  ) {}

  onModuleInit(): void {
    this.products.readSalePricesFrom(this);
  }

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

  /** For campaigns: a lower price of these products for some time. The list price stays as it is. */
  async startDiscounts(discounts: ICampaignDiscounts, transaction: ITransaction): Promise<void> {
    assertDiscounts(discounts);
    await this.prices.addDiscounts(discounts, transaction);
  }

  /** Ends what is running or planned of a campaign, at once; answers how many products that were. Safe to repeat. */
  endDiscounts(campaignRef: string, transaction: ITransaction): Promise<number> {
    return this.prices.endDiscounts(campaignRef, new Date(), transaction);
  }
}
