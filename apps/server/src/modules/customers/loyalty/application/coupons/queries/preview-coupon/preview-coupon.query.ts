import { Query } from '@nestjs/cqrs';
import type { ICoupon } from '../../../../domain/coupons/coupon.entity.js';

export type CouponPreview = Pick<
  ICoupon,
  | 'code'
  | 'benefitType'
  | 'discountPercent'
  | 'fixedAmountVnd'
  | 'maxDiscountVnd'
  | 'maxShippingVnd'
  | 'minOrderVnd'
  | 'cartType'
  | 'expiresAt'
>;

/** What a typed code gives, or why it cannot be used now. The cart decides later whether it fits the goods. */
export class PreviewCouponQuery extends Query<CouponPreview> {
  constructor(
    readonly userId: number,
    readonly code: string,
    readonly subtotalVnd: number,
  ) {
    super();
  }
}
