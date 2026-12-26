import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IPromotionState } from '../../../domain/actions/promotion.policy.js';

export interface IShopStateReader {
  /**
   * One write of the agent at a time until the transaction ends: two never pass a check against the same state, such as
   * two discounts on one product.
   */
  serialize(transaction: ITransaction): Promise<void>;
  /** `code`: read this coupon too, whoever made it. */
  readPromotions(
    code: string | null,
    now: Date,
    transaction: ITransaction,
  ): Promise<Omit<IPromotionState, 'now' | 'marginFloorPercent'>>;
}

export const SHOP_STATE_READER = Symbol('SHOP_STATE_READER');
