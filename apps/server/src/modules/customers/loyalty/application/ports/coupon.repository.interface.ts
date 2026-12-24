import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { Coupon, ICoupon } from '../../domain/coupon.entity.js';
import type { IVoucherReward } from '../../domain/reward.policy.js';

/** The voucher of one member, used once. */
export interface INewRewardCoupon extends Pick<ICoupon, 'code' | 'startsAt' | 'expiresAt'> {
  readonly ownerUserId: number;
  readonly reward: IVoucherReward;
  readonly policySnapshot: object;
}

/** The same as the member sees it. */
export interface IRewardCoupon extends Pick<
  ICoupon,
  'id' | 'code' | 'discountPercent' | 'fixedAmountVnd' | 'maxDiscountVnd' | 'minOrderVnd' | 'reservedOrderId' | 'usedAt'
> {
  readonly expirationDate: Date;
}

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
  addReward(coupon: INewRewardCoupon, transaction: ITransaction): Promise<number>;
  listRewards(ownerUserId: number, couponIds: readonly number[]): Promise<IRewardCoupon[]>;
}

export const COUPON_REPOSITORY = Symbol('COUPON_REPOSITORY');
