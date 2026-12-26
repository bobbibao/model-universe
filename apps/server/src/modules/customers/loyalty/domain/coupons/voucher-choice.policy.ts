import type { Coupon } from './coupon.entity.js';

/** What one code does for a cart. */
export interface IVoucherResult {
  readonly coupon: Coupon;
  /** The stable reason why it does nothing. */
  readonly refusal: string | null;
  /** Off the goods, or off the shipping fee for a free-shipping code. */
  readonly discountVnd: number;
  readonly rankDiscountVnd: number;
  /** Why the benefit of the tier does not come on top. */
  readonly rankRefusal: string | null;
}

const savedVnd = ({ discountVnd, rankDiscountVnd }: IVoucherResult): number => discountVnd + rankDiscountVnd;
const isBought = ({ coupon }: IVoucherResult): number => Number(coupon.props.source === 'loyalty');

/** The code of this kind that saves the most; then one that cost no points, then the one that ends first. */
export const bestVoucher = (
  results: readonly IVoucherResult[],
  benefitType: 'discount' | 'freeship',
): IVoucherResult | null =>
  results
    .filter(({ coupon, refusal }) => refusal === null && coupon.props.benefitType === benefitType)
    .toSorted(
      (a, b) =>
        savedVnd(b) - savedVnd(a) ||
        isBought(a) - isBought(b) ||
        a.coupon.props.expiresAt.getTime() - b.coupon.props.expiresAt.getTime(),
    )[0] ?? null;

interface IScopedLine {
  readonly sku: string;
  readonly unitVnd: number;
  readonly quantity: number;
}

/** How much more of the goods the code counts the cart needs to reach its minimum. */
export const missingVnd = ({ props }: Coupon, shopLines: readonly IScopedLine[]): number => {
  const countedVnd = shopLines
    .filter(({ sku }) => !props.eligibleSkus?.length || props.eligibleSkus.includes(sku))
    .filter(({ sku }) => !props.excludedSkus?.includes(sku))
    .reduce((sum, { unitVnd, quantity }) => sum + unitVnd * quantity, 0);
  return Math.max(0, props.minOrderVnd - countedVnd);
};
