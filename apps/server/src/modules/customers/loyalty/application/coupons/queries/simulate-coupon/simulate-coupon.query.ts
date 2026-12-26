import { Query } from '@nestjs/cqrs';
import type { ICoupon } from '../../../../domain/coupons/coupon.entity.js';
import type { IVoucherSimulation } from '../../../../domain/coupons/voucher-calculator.policy.js';

export interface ISimulatedCoupon extends IVoucherSimulation {
  readonly coupon: Pick<ICoupon, 'id' | 'code' | 'discountPercent' | 'maxDiscountVnd' | 'budgetVnd'>;
}

/** What a code would do to every product of the shop that is in stock. It saves nothing. */
export class SimulateCouponQuery extends Query<ISimulatedCoupon> {
  constructor(readonly code: string) {
    super();
  }
}
