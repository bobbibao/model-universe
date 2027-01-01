import { instantOf, shopClock } from '../../../lib/dates/shop-clock';
import type { CouponRow, CouponTerms } from './coupon';

const MONTH_MS = 30 * 86_400_000;
const CODE = /^[A-Z0-9_-]{3,30}$/;
const CODE_MAX = 30;
/** Without the characters people take for one another. */
const CODE_CHARACTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const RANDOM_LENGTH = 8;
const MAX_SHIPPING_VND = 500_000;
const GUARDED_PERCENT = { min: 8, max: 25 } as const;

type Kind = NonNullable<CouponTerms['kind']>;
type Benefit = NonNullable<CouponTerms['benefitType']>;
type Cart = NonNullable<CouponTerms['cartType']>;
type Tier = NonNullable<CouponTerms['minTier']>;

/** What the form shows. Counts are text while somebody types them. */
export interface ICouponDraft {
  readonly code: string;
  readonly title: string;
  readonly description: string;
  readonly kind: Kind;
  readonly benefitType: Benefit;
  readonly percent: string;
  readonly maxDiscountVnd: number | null;
  readonly maxShippingVnd: number | null;
  readonly minOrderVnd: number | null;
  readonly cartType: Cart;
  readonly eligibleSkus: string;
  readonly excludedSkus: string;
  readonly minTier: Tier | '';
  readonly usageLimit: string;
  readonly budgetVnd: number | null;
  readonly isClaimRequired: boolean;
  readonly claimLimit: string;
  readonly isPublic: boolean;
  readonly isProfitGuarded: boolean;
  readonly isActive: boolean;
  /** On the clock of the shop. */
  readonly from: string;
  readonly to: string;
}

/** A code for everybody that pays a part of the delivery while it runs. */
export const FREE_SHIPPING_START: Partial<ICouponDraft> = { benefitType: 'freeship', isPublic: true };

export const newDraft = (now: Date): ICouponDraft => ({
  ...{ code: '', title: '', description: '', kind: 'standard', benefitType: 'discount', percent: '10' },
  ...{ maxDiscountVnd: null, maxShippingVnd: null, minOrderVnd: null, cartType: 'any', eligibleSkus: '' },
  ...{ excludedSkus: '', minTier: '', usageLimit: '', budgetVnd: null, isClaimRequired: false, claimLimit: '' },
  ...{ isPublic: false, isProfitGuarded: false, isActive: true },
  from: `${shopClock(now).slice(0, 10)}T00:00`,
  to: `${shopClock(new Date(now.getTime() + MONTH_MS)).slice(0, 10)}T23:59`,
});

export const draftOf = (coupon: CouponRow): ICouponDraft => ({
  code: coupon.code,
  title: coupon.title,
  description: coupon.description ?? '',
  kind: coupon.kind === 'member_template' ? 'member_template' : 'standard',
  benefitType: coupon.benefitType,
  percent: String(coupon.discountPercent),
  maxDiscountVnd: coupon.maxDiscountVnd,
  maxShippingVnd: coupon.maxShippingVnd,
  minOrderVnd: coupon.minOrderVnd > 0 ? coupon.minOrderVnd : null,
  cartType: coupon.cartType,
  eligibleSkus: (coupon.eligibleSkus ?? []).join(', '),
  excludedSkus: (coupon.excludedSkus ?? []).join(', '),
  minTier: coupon.minTier ?? '',
  usageLimit: String(coupon.usageLimit ?? ''),
  budgetVnd: coupon.budgetVnd,
  isClaimRequired: coupon.isClaimRequired,
  claimLimit: String(coupon.claimLimit ?? ''),
  isPublic: coupon.isPublic,
  isProfitGuarded: coupon.isProfitGuarded,
  isActive: coupon.isActive,
  from: shopClock(coupon.startsAt),
  to: shopClock(coupon.expiresAt),
});

/** A code nobody guesses, after a prefix such as `SALE`. */
export const randomCode = (prefix: string): string => {
  const numbers = [...crypto.getRandomValues(new Uint8Array(RANDOM_LENGTH))];
  const random = numbers.map((number) => CODE_CHARACTERS.charAt(number % CODE_CHARACTERS.length)).join('');
  return `${prefix.toUpperCase().replaceAll(/[^A-Z0-9]/g, '')}${random}`.slice(0, CODE_MAX);
};

/** The shop always keeps its profit on the codes of members. */
const isGuarded = ({ kind, isProfitGuarded }: ICouponDraft): boolean => kind === 'member_template' || isProfitGuarded;

const percentError = (draft: ICouponDraft): string | undefined => {
  if (draft.benefitType === 'freeship') return undefined;
  const { min, max } = isGuarded(draft) ? GUARDED_PERCENT : { min: 1, max: 100 };
  const percent = Number(draft.percent);
  return percent >= min && percent <= max ? undefined : `Từ ${min} đến ${max}%.`;
};

/** What is still wrong. The server checks all of it again. */
export const couponErrorsOf = (draft: ICouponDraft) => {
  const { code, title, benefitType, maxShippingVnd, from, to, usageLimit, claimLimit } = draft;
  const isShippingRight = maxShippingVnd !== null && maxShippingVnd >= 1 && maxShippingVnd <= MAX_SHIPPING_VND;
  return {
    code: CODE.test(code) ? undefined : 'Mã cần 3 đến 30 chữ không dấu, số, dấu - hoặc _.',
    title: title.trim() ? undefined : 'Nhập tiêu đề.',
    percent: percentError(draft),
    maxShippingVnd: benefitType === 'freeship' && !isShippingRight ? 'Nhập số tiền từ 1 đến 500.000 ₫.' : undefined,
    usageLimit: usageLimit === '0' ? 'Từ 1 lượt, hoặc để trống.' : undefined,
    claimLimit: draft.isClaimRequired && claimLimit === '0' ? 'Từ 1 lượt, hoặc để trống.' : undefined,
    from: from ? undefined : 'Chọn giờ bắt đầu.',
    to: to && to > from ? undefined : 'Giờ kết thúc phải sau giờ bắt đầu.',
  };
};
export type CouponErrors = Partial<ReturnType<typeof couponErrorsOf>>;

const countOf = (text: string): number | null => (text === '' ? null : Number(text));
const skusOf = (text: string): string[] => text.split(/[\s,]+/).filter(Boolean);

/** The clock shows no seconds, so a time nobody touched stays exactly as it was. */
const instant = (clock: string, before: string | undefined): string =>
  before !== undefined && shopClock(before) === clock ? before : instantOf(clock);

/** A draft without errors as the server takes it. */
export const termsOf = (draft: ICouponDraft, before?: CouponRow): CouponTerms => {
  const { from, to, percent, usageLimit, claimLimit, eligibleSkus, excludedSkus, minTier, ...same } = draft;
  const isFreeShipping = draft.benefitType === 'freeship';
  return {
    ...same,
    title: draft.title.trim(),
    description: draft.description.trim() || null,
    discountPercent: isFreeShipping ? 0 : Number(percent),
    maxShippingVnd: isFreeShipping ? draft.maxShippingVnd : null,
    maxDiscountVnd: isFreeShipping ? null : draft.maxDiscountVnd,
    minOrderVnd: draft.minOrderVnd ?? 0,
    eligibleSkus: skusOf(eligibleSkus),
    excludedSkus: skusOf(excludedSkus),
    minTier: minTier === '' ? null : minTier,
    usageLimit: countOf(usageLimit),
    claimLimit: draft.isClaimRequired ? countOf(claimLimit) : null,
    isProfitGuarded: isGuarded(draft),
    startsAt: instant(from, before?.startsAt),
    expiresAt: instant(to, before?.expiresAt),
  };
};
