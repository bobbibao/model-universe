import type { ICoupon } from './coupon.entity.js';

/** A voucher the shop writes for one member, used once. */
export interface INewMemberCoupon extends Pick<
  ICoupon,
  | 'code'
  | 'startsAt'
  | 'expiresAt'
  | 'benefitType'
  | 'discountPercent'
  | 'fixedAmountVnd'
  | 'maxDiscountVnd'
  | 'maxShippingVnd'
  | 'minOrderVnd'
> {
  readonly title: string;
  readonly ownerUserId: number;
  readonly isProfitGuarded: boolean;
  /** Under which rules it was written. */
  readonly policySnapshot: object;
}
