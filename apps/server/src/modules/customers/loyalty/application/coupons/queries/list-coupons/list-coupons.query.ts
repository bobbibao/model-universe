import { Query } from '@nestjs/cqrs';
import type { IPage } from '#common/application/page.interface.js';
import type { ICouponRecord } from '../../../../domain/coupons/coupon-terms.policy.js';
import type { ICouponSearch } from '../../ports/coupon-catalog.interface.js';

export class ListCouponsQuery extends Query<IPage<ICouponRecord>> {
  constructor(readonly search: ICouponSearch) {
    super();
  }
}
