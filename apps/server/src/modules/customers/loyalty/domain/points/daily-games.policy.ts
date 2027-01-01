import type { INewMemberCoupon } from '../coupons/member-coupon.js';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** Asia/Ho_Chi_Minh is UTC+7 without daylight saving. */
const SHOP_OFFSET_MS = 7 * HOUR_MS;

/** The day in the shop, `2026-12-24`. */
export const shopDate = (instant: Date): string =>
  new Date(instant.getTime() + SHOP_OFFSET_MS).toISOString().slice(0, 10);

const CHECK_IN_POINTS = [1, 1, 2, 2, 3, 3, 5] as const;

export interface ICheckIn {
  readonly date: string;
  /** How many days without a missed one. */
  readonly streak: number;
}

/** The streak of today: a missed day starts again. `null` when the member was here today. */
export const nextCheckIn = (last: ICheckIn | null, now: Date): ICheckIn | null => {
  const date = shopDate(now);
  if (last?.date === date) return null;
  const isInARow = last?.date === shopDate(new Date(now.getTime() - DAY_MS));
  return { date, streak: isInARow ? last.streak + 1 : 1 };
};

/** What a day of the streak gives; the seventh also gives free shipping, then the week starts again. */
export const checkInReward = (streak: number) => {
  const index = (Math.max(1, streak) - 1) % CHECK_IN_POINTS.length;
  return { day: index + 1, points: CHECK_IN_POINTS[index] ?? 0, isFreeShipping: index === CHECK_IN_POINTS.length - 1 };
};

/** A voucher from a game, for some days. */
export const couponFor = (
  userId: number,
  terms: Pick<INewMemberCoupon, 'code' | 'title' | 'minOrderVnd'> &
    Partial<Pick<INewMemberCoupon, 'discountPercent' | 'maxDiscountVnd' | 'maxShippingVnd'>>,
  days: number,
  now: Date,
): INewMemberCoupon => ({
  benefitType: terms.maxShippingVnd ? 'freeship' : 'discount',
  discountPercent: 0,
  fixedAmountVnd: 0,
  maxDiscountVnd: null,
  maxShippingVnd: null,
  ...terms,
  ownerUserId: userId,
  startsAt: now,
  expiresAt: new Date(now.getTime() + days * DAY_MS),
  isProfitGuarded: true,
  policySnapshot: { ruleVersion: 'v6.2', issuedAt: now.toISOString() },
});

/** One per member and day, so its code says which. */
export const codeOf = (prefix: string, userId: number, now: Date) =>
  `${prefix}${shopDate(now).replaceAll('-', '').slice(2)}-${userId}`;

export const checkInCoupon = (userId: number, now: Date): INewMemberCoupon =>
  couponFor(
    userId,
    {
      code: codeOf('CHK', userId, now),
      title: 'Freeship chuỗi 7 ngày',
      maxShippingVnd: 30_000,
      minOrderVnd: 300_000,
    },
    14,
    now,
  );
