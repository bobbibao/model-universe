import { Command } from '@nestjs/cqrs';
import type { ICouponRecord, ICouponTerms } from '../../../../domain/coupons/coupon-terms.policy.js';

export class AddCouponCommand extends Command<ICouponRecord> {
  constructor(
    readonly staffUserId: number,
    readonly terms: ICouponTerms,
  ) {
    super();
  }
}
