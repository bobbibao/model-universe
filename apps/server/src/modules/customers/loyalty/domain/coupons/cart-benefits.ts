import {
  type FreeShippingRefusal,
  type ICheckoutBenefits,
  type IRankBenefit,
  type MemberTier,
  VOUCHER_RULE_VERSION,
} from '@mu/domain';
import type { Coupon } from './coupon.entity.js';

/** What a customer may know. A code that costs the shop too much is only `NOT_FOR_THIS_CART`: profit stays internal. */
export type BenefitRefusal =
  'SKU_INELIGIBLE' | 'MISSING_DATA' | 'MINIMUM_ORDER' | 'CART_TYPE' | 'NO_SHIPPING_FEE' | 'NOT_FOR_THIS_CART';

/** The codes an order or a hold used and what they took off. It keeps them to give them back when it is cancelled. */
export interface IUsedCoupons {
  readonly couponCode: string | null;
  readonly voucherDiscountVnd: number;
  readonly freeshipCode: string | null;
  readonly shippingDiscountVnd: number;
}

export interface ICartBenefits extends IUsedCoupons {
  /** Why the code does not apply to this cart; the order is refused then. */
  readonly voucherRefusal: BenefitRefusal | null;
  readonly freeshipRefusal: BenefitRefusal | null;
  /** The benefit of the member's tier, offered on top of a main voucher. */
  readonly rank: IRankBenefit | null;
  readonly rankDiscountVnd: number;
  readonly rankRefusal: BenefitRefusal | null;
  /** Voucher and rank together, off the goods. */
  readonly discountVnd: number;
  /** What the order will earn once it is delivered and paid. */
  readonly earnedPoints: number;
  readonly ruleVersion: string;
  /** Of the approved voucher policy; `null` while the shop uses the values of the rule version. */
  readonly policyVersion: number | null;
  /** For `benefit_snapshot` of the order; `internal` is for staff only. */
  readonly snapshot: Readonly<Record<string, unknown>> | null;
}

const PUBLIC_REFUSALS: Readonly<Record<FreeShippingRefusal, BenefitRefusal>> = {
  SKU_INELIGIBLE: 'SKU_INELIGIBLE',
  MISSING_DATA: 'MISSING_DATA',
  MINIMUM_ORDER: 'MINIMUM_ORDER',
  CART_TYPE: 'CART_TYPE',
  NO_SHIPPING_FEE: 'NO_SHIPPING_FEE',
  NO_STANDARD_PROFIT: 'NOT_FOR_THIS_CART',
  INSUFFICIENT_PROFIT_80: 'NOT_FOR_THIS_CART',
  INSUFFICIENT_PROFIT_75: 'NOT_FOR_THIS_CART',
  MIN_ABSOLUTE_PROFIT: 'NOT_FOR_THIS_CART',
  MIN_MARGIN: 'NOT_FOR_THIS_CART',
};

export const publicRefusal = (refusal: FreeShippingRefusal | null): BenefitRefusal | null =>
  refusal && PUBLIC_REFUSALS[refusal];

export interface IBenefitContext {
  readonly voucher: Coupon | null;
  readonly freeship: Coupon | null;
  readonly tier: MemberTier;
  readonly rank: IRankBenefit | null;
  readonly policyVersion: number | null;
  /** Goods of the shop in the cart. */
  readonly subtotalVnd: number;
  readonly productIds: readonly number[];
}

const statusOf = ({ evaluation }: ICheckoutBenefits): string | null => {
  if (!evaluation) return null;
  return evaluation.isRankApplied ? 'STACK_VALID' : 'VOUCHER_ONLY_VALID';
};

/** Same fields as the orders of the first shop, which reports and the order pages read. */
export const benefitSnapshot = (benefits: ICheckoutBenefits, context: IBenefitContext): ICartBenefits['snapshot'] => {
  const { evaluation } = benefits;
  const { voucher, freeship, rank, tier } = context;
  if (!voucher && !freeship) return null;
  return {
    kind: VOUCHER_RULE_VERSION,
    ruleVersion: VOUCHER_RULE_VERSION,
    policyVersion: context.policyVersion,
    tier: tier.name,
    status: statusOf(benefits),
    voucher: voucher && {
      couponCode: voucher.props.code,
      source: voucher.props.source,
      discountPercent: voucher.props.discountPercent,
      fixedAmountVnd: voucher.props.fixedAmountVnd || null,
      maxDiscountVnd: voucher.props.maxDiscountVnd,
      discountVnd: benefits.voucherDiscountVnd,
      approved: voucher.isCampaignCode,
    },
    rank: rank && {
      ...rank,
      tier: tier.name,
      discountVnd: benefits.rankDiscountVnd,
      refusal: publicRefusal(benefits.rankRefusal),
    },
    freeship: freeship && {
      couponCode: freeship.props.code,
      maxShippingVnd: freeship.props.maxShippingVnd ?? 0,
      shippingDiscountVnd: benefits.shippingDiscountVnd,
    },
    scope: 'shop_owned',
    basisVnd: context.subtotalVnd,
    discountVnd: benefits.voucherDiscountVnd + benefits.rankDiscountVnd,
    earnedPoints: evaluation?.earnedPoints ?? null,
    eligibleProductIds: context.productIds,
    internal: evaluation && {
      standardProfitVnd: evaluation.standardProfitVnd,
      plainProfitVnd: evaluation.plainProfitVnd,
      stackProfitVnd: evaluation.stackProfitVnd,
    },
  };
};
