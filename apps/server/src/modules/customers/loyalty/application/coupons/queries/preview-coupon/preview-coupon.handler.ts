import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { couponNotFound } from '../../../../domain/coupons/coupon.entity.js';
import { COUPON_REPOSITORY, type ICouponRepository } from '../../ports/coupon.repository.interface.js';
import { type CouponPreview, PreviewCouponQuery } from './preview-coupon.query.js';

@QueryHandler(PreviewCouponQuery)
export class PreviewCouponHandler implements IQueryHandler<PreviewCouponQuery> {
  constructor(@Inject(COUPON_REPOSITORY) private readonly coupons: ICouponRepository) {}

  async execute({ userId, code, subtotalVnd }: PreviewCouponQuery): Promise<CouponPreview> {
    const coupon = await this.coupons.find(code);
    if (!coupon) throw couponNotFound();
    coupon.assertLive(subtotalVnd, userId, new Date());
    const { props } = coupon;
    return {
      code: props.code,
      benefitType: props.benefitType,
      discountPercent: props.discountPercent,
      fixedAmountVnd: props.fixedAmountVnd,
      maxDiscountVnd: props.maxDiscountVnd,
      maxShippingVnd: props.maxShippingVnd,
      minOrderVnd: props.minOrderVnd,
      cartType: props.cartType,
      expiresAt: props.expiresAt,
    };
  }
}
