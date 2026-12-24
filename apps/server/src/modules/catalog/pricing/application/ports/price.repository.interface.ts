import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { ICampaignDiscounts, IDiscount } from '../../domain/sale-price.policy.js';
import type { ICostProfile } from '../../domain/unit-cost.js';

export interface IPriceRepository {
  /** By product id: started, not ended and not taken back. The oldest first. */
  runningDiscounts(
    productIds: readonly number[],
    now: Date,
    transaction?: ITransaction,
  ): Promise<ReadonlyMap<number, readonly IDiscount[]>>;
  addDiscounts(discounts: ICampaignDiscounts, transaction: ITransaction): Promise<void>;
  /** Answers how many were running or planned. */
  endDiscounts(campaignRef: string, now: Date, transaction: ITransaction): Promise<number>;
  /** By product id; a product without an approved profile is missing. */
  approvedCosts(productIds: readonly number[], transaction?: ITransaction): Promise<ReadonlyMap<number, ICostProfile>>;
}

export const PRICE_REPOSITORY = Symbol('PRICE_REPOSITORY');
