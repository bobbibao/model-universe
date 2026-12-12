// The terms a customer reads for one voucher ("Chi tiết"): every condition the checkout enforces, as data the client
// renders in the customer's language. Built from the coupon row only; product names for SKU limits are resolved by the
// caller (voucherTermsFor in VoucherService).

export interface VoucherTermsProduct {
  id: number;
  name: string;
}

export interface VoucherTerms {
  // Free text the admin wrote for the campaign, shown first.
  description: string | null;
  benefitType: 'discount' | 'freeship';
  discountPercent: number;
  fixedAmountVnd: number | null;
  maxDiscountVnd: number | null;
  maxShippingVnd: number | null;
  // Counted on the shop's own merchandise at the price paid, before shipping.
  minOrderVnd: number;
  cartType: 'any' | 'single' | 'basket';
  // Only these products count toward the code (null: every shop product), and never these.
  onlyProducts: VoucherTermsProduct[] | null;
  excludedProducts: VoucherTermsProduct[] | null;
  // Products beyond the listed ones (the lists are capped).
  moreOnly: number;
  moreExcluded: number;
  minTier: string | null;
  startsAt: string;
  expiresAt: string;
  // A code issued to one customer for one order (member, loyalty and rewards).
  personal: boolean;
  // Uses left across all customers for a shared code (null: unlimited or personal).
  usesLeft: number | null;
  requiresClaim: boolean;
  // Shop discount codes are checked against the shop's minimum profit on the cart and can carry the rank benefit;
  // agent campaign codes have their own approved limits.
  profitChecked: boolean;
}

// Vietnamese tier names for customer-facing reasons (the client shows the same names from messages/tiers).
export const TIER_NAMES: Record<string, string> = {
  MEMBER: 'Thành viên',
  BRONZE: 'Đồng',
  SILVER: 'Bạc',
  GOLD: 'Vàng',
  PLATINUM: 'Bạch kim',
  EMERALD: 'Lục bảo',
  DIAMOND: 'Kim cương',
};

export const TERMS_PRODUCT_LIMIT = 12;

export interface TermsCoupon {
  description?: string | null;
  benefitType?: string | null;
  discountPercent: number;
  fixedAmountVnd?: number | null;
  maxDiscountVnd?: number | null;
  maxShippingVnd?: number | null;
  minOrderVnd: number;
  cartType?: string | null;
  eligibleSkus?: string[] | null;
  excludedSkus?: string[] | null;
  minTier?: string | null;
  startDate: Date | string;
  expirationDate: Date | string;
  ownerUserId?: number | null;
  usageLimit?: number | null;
  usageCount?: number | null;
  requiresClaim?: boolean | null;
  source?: string | null;
}

const products = (skus: string[] | null | undefined, bySku: ReadonlyMap<string, VoucherTermsProduct>) => {
  if (!skus?.length) return { list: null, more: 0 };
  const known = skus.map((sku) => bySku.get(sku)).filter((item): item is VoucherTermsProduct => !!item);
  return { list: known.slice(0, TERMS_PRODUCT_LIMIT), more: Math.max(0, known.length - TERMS_PRODUCT_LIMIT) };
};

export const buildVoucherTerms = (
  coupon: TermsCoupon,
  bySku: ReadonlyMap<string, VoucherTermsProduct> = new Map(),
): VoucherTerms => {
  const freeship = coupon.benefitType === 'freeship';
  const only = products(coupon.eligibleSkus, bySku);
  const excluded = products(coupon.excludedSkus, bySku);
  const cartType = coupon.cartType === 'single' || coupon.cartType === 'basket' ? coupon.cartType : 'any';
  return {
    description: coupon.description?.trim() || null,
    benefitType: freeship ? 'freeship' : 'discount',
    discountPercent: coupon.discountPercent,
    fixedAmountVnd: coupon.fixedAmountVnd || null,
    maxDiscountVnd: coupon.maxDiscountVnd ?? null,
    maxShippingVnd: coupon.maxShippingVnd ?? null,
    minOrderVnd: coupon.minOrderVnd ?? 0,
    cartType,
    // An SKU list whose products no longer exist still limits the code: show it as "selected products" with no names.
    onlyProducts: coupon.eligibleSkus?.length ? (only.list ?? []) : null,
    excludedProducts: excluded.list,
    moreOnly: only.more,
    moreExcluded: excluded.more,
    minTier: coupon.minTier ?? null,
    startsAt: new Date(coupon.startDate).toISOString(),
    expiresAt: new Date(coupon.expirationDate).toISOString(),
    personal: !!coupon.ownerUserId,
    usesLeft:
      coupon.ownerUserId || coupon.usageLimit === null || coupon.usageLimit === undefined
        ? null
        : Math.max(0, coupon.usageLimit - (coupon.usageCount ?? 0)),
    requiresClaim: !!coupon.requiresClaim,
    profitChecked: !freeship && coupon.source !== 'agent',
  };
};

// Every SKU the coupons' terms name, to resolve to product names in one query.
export const termsSkus = (coupons: Pick<TermsCoupon, 'eligibleSkus' | 'excludedSkus'>[]) => [
  ...new Set(coupons.flatMap((coupon) => [...(coupon.eligibleSkus ?? []), ...(coupon.excludedSkus ?? [])])),
];
