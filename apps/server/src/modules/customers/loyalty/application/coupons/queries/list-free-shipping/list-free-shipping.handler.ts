import type { IFreeShippingTier } from '@mu/domain';
import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { COUPON_REPOSITORY, type ICouponRepository } from '../../coupon.repository.interface.js';
import { ListFreeShippingQuery } from './list-free-shipping.query.js';

@QueryHandler(ListFreeShippingQuery)
export class ListFreeShippingHandler implements IQueryHandler<ListFreeShippingQuery> {
  constructor(@Inject(COUPON_REPOSITORY) private readonly coupons: ICouponRepository) {}

  async execute(): Promise<IFreeShippingTier[]> {
    const standing = await this.coupons.listStanding(new Date());
    return standing.flatMap(({ coupon: { props, isForAnyGoods } }) =>
      props.benefitType === 'freeship' && props.maxShippingVnd !== null && isForAnyGoods
        ? { code: props.code, minOrderVnd: props.minOrderVnd, maxShippingVnd: props.maxShippingVnd }
        : [],
    );
  }
}
