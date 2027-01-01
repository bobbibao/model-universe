// The benefits of one order: a main voucher (refused, never shrunk), the rank benefit on top of it, then free shipping,
// which is refused rather than taking away a benefit that was already accepted.
import type { IRankBenefit } from './member-tier.js';
import {
  evaluateVoucher,
  type IVoucher,
  type IVoucherEvaluation,
  type IVoucherLine,
  type VoucherRefusal,
} from './voucher.js';
import type { IVoucherPolicy } from './voucher-policy.js';

export type FreeShippingRefusal = VoucherRefusal | 'NO_SHIPPING_FEE';

export interface IFreeShipping {
  readonly minimumOrderVnd: number;
  readonly maximumVnd: number;
  /** `false` for the codes the owner exempted from the profit checks. */
  readonly isGuarded: boolean;
}

export interface ICheckoutInput {
  readonly lines: readonly IVoucherLine[];
  readonly voucher: IVoucher | null;
  /** The discount of a campaign code (`campaignDiscountVnd`) in place of a voucher; it takes no rank benefit. */
  readonly campaignDiscountVnd: number | null;
  readonly rank: IRankBenefit | null;
  readonly freeShipping: IFreeShipping | null;
  readonly shippingFeeVnd: number;
  readonly policy: IVoucherPolicy;
}

export interface ICheckoutBenefits {
  /** Of the accepted main voucher; includes the free shipping it carries. */
  readonly evaluation: IVoucherEvaluation | null;
  readonly voucherDiscountVnd: number;
  readonly voucherRefusal: VoucherRefusal | null;
  readonly rankDiscountVnd: number;
  readonly rankRefusal: VoucherRefusal | null;
  readonly shippingDiscountVnd: number;
  readonly freeShippingRefusal: FreeShippingRefusal | null;
}

const fixedDiscount = (fixedVnd: number): IVoucher => ({
  percentBps: 0,
  fixedVnd,
  capVnd: null,
  minimumOrderVnd: 0,
  cartType: 'any',
  eligibleSkus: null,
  excludedSkus: null,
  isGuarded: true,
});

export const evaluateCheckout = (input: ICheckoutInput): ICheckoutBenefits => {
  const { lines, voucher, freeShipping, policy } = input;
  const evaluate = (candidate: IVoucher, rank: IRankBenefit | null, giftVnd = 0) =>
    evaluateVoucher({ lines, voucher: candidate, rank, giftVnd, policy });

  const chosen = voucher && evaluate(voucher, input.rank);
  const accepted = chosen?.refusal === null ? chosen : null;
  const campaignVnd =
    voucher || input.campaignDiscountVnd === null
      ? 0
      : Math.max(0, Math.min(input.campaignDiscountVnd, evaluate(fixedDiscount(0), null).listTotalVnd));

  const applyFreeShipping = (terms: IFreeShipping): Partial<ICheckoutBenefits> => {
    const refuse = (freeShippingRefusal: FreeShippingRefusal) => ({ freeShippingRefusal });
    const [goods, rank] = accepted && voucher ? [voucher, input.rank] : [fixedDiscount(campaignVnd), null];
    const before = accepted ?? evaluate(goods, rank);
    const giftVnd = Math.min(terms.maximumVnd, Math.max(0, input.shippingFeeVnd));
    if (before.listTotalVnd <= 0) return refuse('SKU_INELIGIBLE');
    if (before.listTotalVnd < terms.minimumOrderVnd) return refuse('MINIMUM_ORDER');
    if (giftVnd <= 0) return refuse('NO_SHIPPING_FEE');
    // Shipping covers the whole cart even when the main discount covers selected SKUs.
    if (
      lines.some(
        (line) =>
          line.isShopOwned && line.quantity > 0 && (line.voucherBuybackVnd === null || line.voucherBuybackVnd < 0),
      )
    )
      return refuse('MISSING_DATA');
    if (!terms.isGuarded) return { shippingDiscountVnd: giftVnd };
    if (before.refusal) return refuse(before.refusal);
    const after = evaluate(goods, rank, giftVnd);
    if (after.refusal) return refuse(after.refusal);
    if (before.isRankApplied && !after.isRankApplied) return refuse(after.rankRefusal ?? 'INSUFFICIENT_PROFIT_75');
    return { shippingDiscountVnd: giftVnd, ...(accepted && { evaluation: after }) };
  };

  const shipping = freeShipping && applyFreeShipping(freeShipping);
  const evaluation = shipping?.evaluation ?? accepted;
  return {
    evaluation,
    voucherDiscountVnd: evaluation?.voucherDiscountVnd ?? campaignVnd,
    voucherRefusal: chosen?.refusal ?? null,
    rankDiscountVnd: evaluation?.rankDiscountVnd ?? 0,
    rankRefusal: evaluation?.rankRefusal ?? null,
    shippingDiscountVnd: shipping?.shippingDiscountVnd ?? 0,
    freeShippingRefusal: shipping?.freeShippingRefusal ?? null,
  };
};
