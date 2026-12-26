import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ProductsFacade } from '../products/index.js';
import {
  type IDiscountRecord,
  type IPriceRepository,
  PRICE_REPOSITORY,
} from './application/ports/price.repository.interface.js';
import {
  assertDiscounts,
  type IAgentDiscounts,
  type ICampaignDiscounts,
  type IPricedItem,
  type ISalePrice,
  salePrice,
} from './domain/sale-price.policy.js';
import { unitCostVnd } from './domain/unit-cost.js';

export interface IAgentDiscountUndo {
  readonly discountIds: readonly number[];
  /** Ended for the new ones. */
  readonly replacedIds: readonly number[];
}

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

  /** For the rules of promotions: what has not reached its end at `now`, and everything that started after `since`. */
  listDiscounts(
    period: { readonly now: Date; readonly since: Date },
    transaction: ITransaction,
  ): Promise<IDiscountRecord[]> {
    return this.prices.listDiscounts(period, transaction);
  }

  /** By campaign, how many of its discounts run now; one without any is missing. */
  countRunningDiscounts(campaignRefs: readonly string[], now: Date): Promise<ReadonlyMap<string, number>> {
    return this.prices.countRunning(campaignRefs, now);
  }

  /** For campaigns: a lower price of these products for some time. The list price stays as it is. */
  async startDiscounts(discounts: ICampaignDiscounts, transaction: ITransaction): Promise<void> {
    assertDiscounts(discounts);
    await this.prices.addDiscounts(discounts, transaction);
  }

  /** Ends what is running or planned of a campaign, at once; answers how many products that were. Safe to repeat. */
  endDiscounts(campaignRef: string, transaction: ITransaction): Promise<number> {
    return this.prices.endDiscounts({ campaignRef, isAgentOnly: false }, new Date(), transaction);
  }

  /** The same, but a discount a person made goes on. */
  endAgentDiscounts(campaignRef: string, transaction: ITransaction): Promise<number> {
    return this.prices.endDiscounts({ campaignRef, isAgentOnly: true }, new Date(), transaction);
  }

  /**
   * Only for the gateway of the agent, which holds the discount against its limits: ends what is left of the actions it
   * replaces and starts the new ones. The answer takes it back.
   */
  async startAgentDiscounts(
    { replacedActionIds, ...discounts }: IAgentDiscounts & { readonly replacedActionIds: readonly number[] },
    transaction: ITransaction,
  ): Promise<IAgentDiscountUndo> {
    assertDiscounts(discounts);
    const replacedIds = replacedActionIds.length
      ? await this.prices.endAgentDiscounts(replacedActionIds, new Date(), transaction)
      : [];
    return { discountIds: await this.prices.addAgentDiscounts(discounts, transaction), replacedIds };
  }

  /** Ends the discounts at once; the ones they replaced run again until their own end. */
  async undoAgentDiscounts(
    { discountIds, replacedIds }: IAgentDiscountUndo,
    transaction: ITransaction,
  ): Promise<{ readonly endedCount: number; readonly resumedCount: number }> {
    const now = new Date();
    return {
      endedCount: await this.prices.endByIds(discountIds, now, transaction),
      resumedCount: replacedIds.length ? await this.prices.resume(replacedIds, now, transaction) : 0,
    };
  }
}
