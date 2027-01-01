import { DEFAULT_FREE_SHIPPING, type IFreeShippingTier, type MemberTierName } from '@mu/domain';
import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';
import type { ICoupon } from './coupon.entity.js';

/** What an admin decides about a code. */
export interface ICouponTerms extends Pick<
  ICoupon,
  | 'code'
  | 'startsAt'
  | 'expiresAt'
  | 'isActive'
  | 'isClaimRequired'
  | 'benefitType'
  | 'discountPercent'
  | 'maxDiscountVnd'
  | 'maxShippingVnd'
  | 'minOrderVnd'
  | 'cartType'
  | 'eligibleSkus'
  | 'excludedSkus'
  | 'usageLimit'
  | 'budgetVnd'
> {
  readonly title: string;
  readonly description: string | null;
  /** `member_template`: every member gets an own code with these terms; nobody types the template. */
  readonly kind: 'standard' | 'member_template';
  readonly minTier: MemberTierName | null;
  /** How many members may save it. */
  readonly claimLimit: number | null;
  /** Shown to everybody. */
  readonly isPublic: boolean;
  readonly isProfitGuarded: boolean;
}

export interface ICouponRecord extends Omit<ICouponTerms, 'kind'> {
  readonly id: number;
  readonly kind: 'standard' | 'member' | 'member_template';
  /** `admin`, `agent`, `member`, or `loyalty` for a reward. */
  readonly source: string;
  readonly ownerUserId: number | null;
  readonly fixedAmountVnd: number;
  readonly usageCount: number;
  readonly budgetUsedVnd: number;
  readonly claimedCount: number;
  readonly usedAt: Date | null;
  readonly createdAt: Date;
}

const MIN_GUARDED_PERCENT = 8;
const MAX_GUARDED_PERCENT = 25;

const invalid = (message: string) => new InvalidRequestError(message, { reason: 'COUPON_TERMS_INVALID' });

/** The parts of the terms that do not fit the kind of code fall away. */
export const settleTerms = (terms: ICouponTerms): ICouponTerms => {
  const isTemplate = terms.kind === 'member_template';
  const isFreeShipping = terms.benefitType === 'freeship';
  return {
    ...terms,
    discountPercent: isFreeShipping ? 0 : terms.discountPercent,
    maxShippingVnd: isFreeShipping ? terms.maxShippingVnd : null,
    isClaimRequired: !isTemplate && terms.isClaimRequired,
    claimLimit: terms.isClaimRequired ? terms.claimLimit : null,
    minTier: terms.minTier === 'MEMBER' ? null : terms.minTier,
    isPublic: !isTemplate && terms.isPublic,
    isProfitGuarded: isTemplate || terms.isProfitGuarded,
  };
};

/** Throws for settled terms that make no sense, or that take back what customers used already. */
export const assertTerms = (
  terms: ICouponTerms,
  used: Pick<ICouponRecord, 'usageCount' | 'budgetUsedVnd'> = { usageCount: 0, budgetUsedVnd: 0 },
): void => {
  const { benefitType, discountPercent, maxShippingVnd, isProfitGuarded, usageLimit, budgetVnd } = terms;
  if (benefitType === 'freeship' && maxShippingVnd === null)
    throw invalid('A free shipping code needs the most it takes off the shipping fee.');
  if (benefitType === 'discount' && discountPercent < 1) throw invalid('The discount is from 1 to 100 percent.');
  if (
    benefitType === 'discount' &&
    isProfitGuarded &&
    (discountPercent < MIN_GUARDED_PERCENT || discountPercent > MAX_GUARDED_PERCENT)
  )
    throw invalid(`A profit-guarded code takes off ${MIN_GUARDED_PERCENT} to ${MAX_GUARDED_PERCENT} percent.`);
  if (terms.startsAt > terms.expiresAt) throw invalid('The code ends before it starts.');
  if (usageLimit !== null && usageLimit < used.usageCount)
    throw invalid(`The code was used ${used.usageCount} times already.`);
  if (budgetVnd !== null && budgetVnd < used.budgetUsedVnd)
    throw invalid(`The code used ${used.budgetUsedVnd} VND of its budget already.`);
};

/** What a member holds is a promise of the shop. */
export const assertEditable = ({ source }: Pick<ICouponRecord, 'source'>): void => {
  if (source === 'loyalty' || source === 'member')
    throw new ConflictError('The voucher of a member cannot be changed.', { reason: 'COUPON_REWARD_IMMUTABLE' });
};

const DAY_MS = 86_400_000;

const publicFreeShipping = ({ code, maxShippingVnd, minOrderVnd }: IFreeShippingTier, now: Date): ICouponTerms => ({
  ...standing(now),
  code,
  title: `Freeship ${maxShippingVnd / 1000}K`,
  description: `Giảm tới ${inVnd(maxShippingVnd)} phí vận chuyển cho đơn từ ${inVnd(minOrderVnd)}.`,
  kind: 'standard',
  benefitType: 'freeship',
  discountPercent: 0,
  maxShippingVnd,
  minOrderVnd,
  isPublic: true,
});

const inVnd = (amountVnd: number) => `${amountVnd.toLocaleString('vi-VN')}đ`;

const standing = (now: Date) =>
  ({
    startsAt: now,
    expiresAt: standingUntil(now),
    isActive: true,
    isClaimRequired: false,
    claimLimit: null,
    maxDiscountVnd: null,
    minTier: null,
    cartType: 'any',
    eligibleSkus: null,
    excludedSkus: null,
    usageLimit: null,
    budgetVnd: null,
    isProfitGuarded: true,
  }) as const;

const standingUntil = (now: Date): Date => new Date(now.getTime() + 365 * DAY_MS);

/**
 * What `DEFAULT_FREE_SHIPPING` took the place of: stopped when it is added, and only then, so an admin can start them
 * again.
 */
export const REPLACED_OFFERS: readonly string[] = ['FREESHIP30', 'FREESHIP50'];

/** The offers the shop always has. An admin may change or stop them. */
export const standingOffers = (now: Date): readonly ICouponTerms[] => [
  publicFreeShipping(DEFAULT_FREE_SHIPPING, now),
  {
    ...standing(now),
    code: 'MEMBER-MONTHLY',
    title: 'Ưu đãi thành viên',
    description: 'Giảm 10% (giá thành viên) cho mọi thành viên, dùng cho mọi đơn hàng.',
    kind: 'member_template',
    benefitType: 'discount',
    discountPercent: 10,
    maxShippingVnd: null,
    minOrderVnd: 0,
    isPublic: false,
  },
];

/** The end of an offer that would end within 30 days moves to a year from now. */
export const renewal = (now: Date) => ({
  endingBefore: new Date(now.getTime() + 30 * DAY_MS),
  until: standingUntil(now),
});
