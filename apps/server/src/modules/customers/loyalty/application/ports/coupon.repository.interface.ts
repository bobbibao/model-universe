import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { Coupon } from '../../domain/coupon.entity.js';

export interface ICouponRepository {
  find(code: string): Promise<Coupon | null>;
  /** Nobody else uses or changes the code until the transaction ends. */
  lock(code: string, transaction: ITransaction): Promise<Coupon | null>;
  /** Its counters and reservation; the terms of a coupon are written elsewhere. */
  saveUse(coupon: Coupon, transaction: ITransaction): Promise<void>;
  /** The rewards reserved for the order are used for good. Safe to repeat. */
  settleOrder(orderId: number, now: Date): Promise<void>;
  /** Nobody can use the running codes the agent made for this campaign any more. Answers how many that were. */
  endCampaign(campaignRef: string, transaction: ITransaction): Promise<number>;
  /** The customer saved the coupon to the wallet. */
  hasClaimed(couponId: number, userId: number, transaction?: ITransaction): Promise<boolean>;
}

export const COUPON_REPOSITORY = Symbol('COUPON_REPOSITORY');
