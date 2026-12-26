import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import type { IPage } from '#common/application/page.interface.js';
import type { ICouponRecord } from '../../../../domain/coupons/coupon-terms.policy.js';
import { COUPON_CATALOG, type ICouponCatalog } from '../../ports/coupon-catalog.interface.js';
import { ListCouponsQuery } from './list-coupons.query.js';

@QueryHandler(ListCouponsQuery)
export class ListCouponsHandler implements IQueryHandler<ListCouponsQuery> {
  constructor(@Inject(COUPON_CATALOG) private readonly coupons: ICouponCatalog) {}

  execute({ search }: ListCouponsQuery): Promise<IPage<ICouponRecord>> {
    return this.coupons.search(search);
  }
}
