import { VOUCHER_RULE_VERSION } from '@mu/domain';
import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { PricingFacade } from '../../../../../../catalog/pricing/index.js';
import { ProductsFacade } from '../../../../../../catalog/products/index.js';
import { normalizeCouponCode } from '../../../../domain/coupons/coupon.entity.js';
import { bestVoucher, missingVnd } from '../../../../domain/coupons/voucher-choice.policy.js';
import { COUPON_REPOSITORY, type ICouponRepository } from '../../ports/coupon.repository.interface.js';
import { BenefitCalculator, type ICartLine } from '../../services/benefit.calculator.js';
import { VoucherPresenter } from '../../services/voucher.presenter.js';
import { CompareVouchersQuery, type IVoucherCart, type IVoucherComparison } from './compare-vouchers.query.js';

@QueryHandler(CompareVouchersQuery)
export class CompareVouchersHandler implements IQueryHandler<CompareVouchersQuery> {
  constructor(
    @Inject(COUPON_REPOSITORY) private readonly coupons: ICouponRepository,
    private readonly calculator: BenefitCalculator,
    private readonly presenter: VoucherPresenter,
    private readonly products: ProductsFacade,
    private readonly pricing: PricingFacade,
  ) {}

  async execute({ userId, cart }: CompareVouchersQuery): Promise<IVoucherComparison> {
    const [lines, wallet] = await Promise.all([
      this.linesOf(cart.items),
      this.coupons.listWallet(userId, cart.codes.map(normalizeCouponCode), new Date()),
    ]);
    const { results, rank, unpricedProductIds } = await this.calculator.compare({
      customerUserId: userId,
      lines,
      coupons: wallet.map(({ coupon }) => coupon),
      shippingFeeVnd: cart.shippingFeeVnd,
    });
    const views = await this.presenter.present(wallet);
    const shopLines = lines
      .filter(({ item }) => item.partnerId === null)
      .map(({ item, price, quantity }) => ({ sku: item.sku, unitVnd: price.salePriceVnd, quantity }));
    return {
      ruleVersion: VOUCHER_RULE_VERSION,
      rank,
      options: views.flatMap((view, index) => {
        const result = results[index];
        if (!result) return [];
        const { coupon, ...outcome } = result;
        return { ...view, ...outcome, missingVnd: missingVnd(coupon, shopLines) };
      }),
      bestCode: bestVoucher(results, 'discount')?.coupon.props.code ?? null,
      bestFreeshipCode: bestVoucher(results, 'freeship')?.coupon.props.code ?? null,
      unpricedProductIds,
    };
  }

  /** What can be bought now, at the price of now. */
  private async linesOf(items: IVoucherCart['items']): Promise<ICartLine[]> {
    const quantities = new Map<number, number>();
    for (const { productId, quantity } of items) quantities.set(productId, (quantities.get(productId) ?? 0) + quantity);
    const products = await this.products.findSaleItems([...quantities.keys()]);
    const prices = await this.pricing.salePrices([...products.values()]);
    return [...quantities].flatMap(([productId, quantity]) => {
      const item = products.get(productId);
      const price = prices.get(productId);
      return item?.isSellable && item.stock >= quantity && price ? { item, price, quantity } : [];
    });
  }
}
