import { InvalidRequestError } from '#common/domain/errors.js';
import type { INewMemberCoupon } from '../coupons/member-coupon.js';
import { codeOf, couponFor, shopDate } from './daily-games.policy.js';

export type WheelPrize =
  | { readonly kind: 'points'; readonly points: number }
  | {
      readonly kind: 'voucher';
      readonly percent: number;
      readonly maxDiscountVnd: number;
      readonly minOrderVnd: number;
    }
  | { readonly kind: 'freeship'; readonly maxShippingVnd: number; readonly minOrderVnd: number }
  | { readonly kind: 'none' };

/** What an admin decides about a field of the wheel. */
export interface IWheelPrizeTerms {
  /** Members read it on the wheel. */
  readonly label: string;
  /** Its chance is this part of the weights of all prizes on the wheel. */
  readonly weight: number;
  readonly prize: WheelPrize;
  /** How long a voucher that was won can be used. */
  readonly validDays: number;
  /** Off the wheel without deleting it. */
  readonly isActive: boolean;
}

export interface IWheelPrize extends IWheelPrizeTerms {
  readonly id: number;
}

/** The most one spin may give away. */
export const WHEEL_LIMITS = {
  labelLength: 40,
  weight: 10_000,
  points: 500,
  percent: 25,
  maxDiscountVnd: 500_000,
  maxShippingVnd: 100_000,
  validDays: 90,
  /** More fields than this cannot be read on a phone. */
  activePrizes: 12,
} as const;

/** Throws when more prizes are on the wheel than fit. None at all closes the wheel. */
export const assertWheel = (prizes: readonly IWheelPrizeTerms[]): void => {
  if (prizes.filter(({ isActive }) => isActive).length > WHEEL_LIMITS.activePrizes)
    throw new InvalidRequestError(`The wheel has room for ${WHEEL_LIMITS.activePrizes} prizes.`, {
      reason: 'WHEEL_FULL',
    });
};

/** The one spin of the day in the ledger. */
export const spinReference = (userId: number, now: Date): string => `wheel:${userId}:${shopDate(now)}:1`;

export const rollsOf = (prizes: readonly Pick<IWheelPrize, 'weight'>[]): number =>
  prizes.reduce((sum, { weight }) => sum + weight, 0);

/** The prize for a whole number from 0 to below `rollsOf(prizes)`. */
export const drawPrize = <T extends Pick<IWheelPrize, 'weight'>>(prizes: readonly T[], roll: number): T => {
  let left = roll;
  for (const prize of prizes) {
    if (left < prize.weight) return prize;
    left -= prize.weight;
  }
  throw new RangeError('The roll is not on the wheel.');
};

/** `null` for points and for no luck. */
export const prizeCoupon = (
  { label, prize, validDays }: Pick<IWheelPrize, 'label' | 'prize' | 'validDays'>,
  userId: number,
  now: Date,
): INewMemberCoupon | null => {
  const title = `Vòng quay: ${label}`;
  if (prize.kind === 'freeship') {
    const { maxShippingVnd, minOrderVnd } = prize;
    const terms = { code: codeOf('WFS', userId, now), title, maxShippingVnd, minOrderVnd };
    return couponFor(userId, terms, validDays, now);
  }
  if (prize.kind === 'voucher') {
    const { percent: discountPercent, maxDiscountVnd, minOrderVnd } = prize;
    const terms = { code: codeOf('WVC', userId, now), title, discountPercent, maxDiscountVnd, minOrderVnd };
    return couponFor(userId, terms, validDays, now);
  }
  return null;
};
