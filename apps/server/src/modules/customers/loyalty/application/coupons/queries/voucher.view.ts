import type { ICoupon } from '../../../domain/coupons/coupon.entity.js';

/** Some of the products a code names; `more` counts the others. */
export interface INamedProducts {
  readonly items: readonly { readonly id: number; readonly name: string }[];
  readonly more: number;
}

/** Every condition of a code that checkout enforces. */
export interface IVoucherView extends Pick<
  ICoupon,
  | 'id'
  | 'code'
  | 'source'
  | 'benefitType'
  | 'discountPercent'
  | 'fixedAmountVnd'
  | 'maxDiscountVnd'
  | 'maxShippingVnd'
  | 'minOrderVnd'
  | 'cartType'
  | 'minTier'
  | 'isClaimRequired'
  | 'startsAt'
  | 'expiresAt'
> {
  readonly title: string;
  readonly description: string | null;
  /** `null`: every product of the shop. */
  readonly onlyProducts: INamedProducts | null;
  readonly excludedProducts: INamedProducts | null;
  readonly isPersonal: boolean;
  /** Of a code for everybody; `null` without a limit. */
  readonly usesLeft: number | null;
}
