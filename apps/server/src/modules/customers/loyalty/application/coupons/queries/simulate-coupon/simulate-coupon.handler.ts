import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { PricingFacade } from '../../../../../../catalog/pricing/index.js';
import { couponNotFound, normalizeCouponCode } from '../../../../domain/coupons/coupon.entity.js';
import { COUPON_REPOSITORY, type ICouponRepository } from '../../ports/coupon.repository.interface.js';
import { BenefitCalculator } from '../../services/benefit.calculator.js';
import { SaleGoodsReader } from '../../../sales/services/sale-goods.reader.js';
import { type ISimulatedCoupon, SimulateCouponQuery } from './simulate-coupon.query.js';

@QueryHandler(SimulateCouponQuery)
export class SimulateCouponHandler implements IQueryHandler<SimulateCouponQuery> {
  constructor(
    @Inject(COUPON_REPOSITORY) private readonly coupons: ICouponRepository,
    private readonly goods: SaleGoodsReader,
    private readonly pricing: PricingFacade,
    private readonly calculator: BenefitCalculator,
  ) {}

  async execute({ code: typed }: SimulateCouponQuery): Promise<ISimulatedCoupon> {
    const coupon = await this.coupons.find(normalizeCouponCode(typed));
    if (!coupon) throw couponNotFound();
    const now = new Date();
    const items = (await this.goods.list(now)).map(({ item }) => item).sort((a, b) => a.id - b.id);
    const prices = await this.pricing.salePrices(items, { now });
    const lines = items.flatMap((item) => {
      const price = prices.get(item.id);
      return price ? { item, price, quantity: 1 } : [];
    });
    const { id, code, discountPercent, maxDiscountVnd, budgetVnd } = coupon.props;
    return {
      coupon: { id, code, discountPercent, maxDiscountVnd, budgetVnd },
      ...(await this.calculator.simulate(coupon, lines)),
    };
  }
}
