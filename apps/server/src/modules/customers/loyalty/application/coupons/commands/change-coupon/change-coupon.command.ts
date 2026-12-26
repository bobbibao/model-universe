import { Command } from '@nestjs/cqrs';
import type { ICouponRecord, ICouponTerms } from '../../../../domain/coupons/coupon-terms.policy.js';

/** Replaces the terms of a code; what customers used of it stays counted. */
export class ChangeCouponCommand extends Command<ICouponRecord> {
  constructor(
    readonly couponId: number,
    readonly staffUserId: number,
    readonly terms: ICouponTerms,
  ) {
    super();
  }
}
