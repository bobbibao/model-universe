import { Inject, Injectable } from '@nestjs/common';
import type { IWalletCoupon } from '../ports/coupon.repository.interface.js';
import { type IShopRecords, SHOP_RECORDS } from '../ports/shop-records.interface.js';
import type { INamedProducts, IVoucherView } from '../queries/voucher.view.js';

const NAMED_PRODUCTS = 12;

@Injectable()
export class VoucherPresenter {
  constructor(@Inject(SHOP_RECORDS) private readonly records: IShopRecords) {}

  /** In the order of `coupons`. */
  async present(coupons: readonly IWalletCoupon[]): Promise<IVoucherView[]> {
    const skus = coupons.flatMap(({ coupon: { props } }) => [
      ...(props.eligibleSkus ?? []),
      ...(props.excludedSkus ?? []),
    ]);
    const products = await this.records.findProductNames([...new Set(skus)]);
    const named = (list: readonly string[] | null): INamedProducts | null => {
      if (!list?.length) return null;
      const known = list.flatMap((sku) => products.get(sku) ?? []);
      return { items: known.slice(0, NAMED_PRODUCTS), more: Math.max(0, known.length - NAMED_PRODUCTS) };
    };
    return coupons.map(({ coupon: { props }, title, description }) => ({
      id: props.id,
      code: props.code,
      title,
      description,
      source: props.source,
      benefitType: props.benefitType,
      discountPercent: props.discountPercent,
      fixedAmountVnd: props.fixedAmountVnd,
      maxDiscountVnd: props.maxDiscountVnd,
      maxShippingVnd: props.maxShippingVnd,
      minOrderVnd: props.minOrderVnd,
      cartType: props.cartType,
      minTier: props.minTier,
      isClaimRequired: props.isClaimRequired,
      startsAt: props.startsAt,
      expiresAt: props.expiresAt,
      onlyProducts: named(props.eligibleSkus),
      excludedProducts: named(props.excludedSkus),
      isPersonal: props.ownerUserId !== null,
      usesLeft:
        props.ownerUserId !== null || props.usageLimit === null
          ? null
          : Math.max(0, props.usageLimit - props.usageCount),
    }));
  }
}
