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

type WheelPrize =
  | { readonly kind: 'points'; readonly points: number }
  | {
      readonly kind: 'voucher';
      readonly percent: number;
      readonly maxDiscountVnd: number;
      readonly minOrderVnd: number;
    }
  | { readonly kind: 'freeship'; readonly maxShippingVnd: number; readonly minOrderVnd: number }
  | { readonly kind: 'none' };

interface IWheelField {
  /** Out of 1,000. */
  readonly weight: number;
  readonly label: string;
  readonly prize: WheelPrize;
}

const WHEEL: readonly IWheelField[] = [
  { weight: 300, label: '+2 điểm', prize: { kind: 'points', points: 2 } },
  { weight: 150, label: '+5 điểm', prize: { kind: 'points', points: 5 } },
  { weight: 40, label: '+20 điểm', prize: { kind: 'points', points: 20 } },
  { weight: 160, label: 'Freeship 30K', prize: { kind: 'freeship', maxShippingVnd: 30_000, minOrderVnd: 300_000 } },
  {
    weight: 110,
    label: 'Giảm 3%',
    prize: { kind: 'voucher', percent: 3, maxDiscountVnd: 50_000, minOrderVnd: 500_000 },
  },
  {
    weight: 40,
    label: 'Giảm 5%',
    prize: { kind: 'voucher', percent: 5, maxDiscountVnd: 100_000, minOrderVnd: 1_000_000 },
  },
  { weight: 200, label: 'Chúc may mắn', prize: { kind: 'none' } },
];
export const WHEEL_PRIZES: readonly string[] = WHEEL.map(({ label }) => label);
export const WHEEL_ROLLS = WHEEL.reduce((sum, { weight }) => sum + weight, 0);

/** The one spin of the day in the ledger. */
export const spinReference = (userId: number, now: Date): string => `wheel:${userId}:${shopDate(now)}:1`;

export interface IDrawnPrize {
  /** The field of the wheel. */
  readonly index: number;
  readonly label: string;
  readonly prize: WheelPrize;
}

/** The field for a whole number from 0 to below `WHEEL_ROLLS`. */
export const drawPrize = (roll: number): IDrawnPrize => {
  let left = roll;
  for (const [index, { weight, label, prize }] of WHEEL.entries()) {
    if (left < weight) return { index, label, prize };
    left -= weight;
  }
  throw new RangeError('The roll is not on the wheel.');
};

const couponFor = (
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
const codeOf = (prefix: string, userId: number, now: Date) =>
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

/** `null` for points and for no luck. */
export const prizeCoupon = ({ label, prize }: IDrawnPrize, userId: number, now: Date): INewMemberCoupon | null => {
  const title = `Vòng quay: ${label}`;
  if (prize.kind === 'freeship') {
    const { maxShippingVnd, minOrderVnd } = prize;
    return couponFor(userId, { code: codeOf('WFS', userId, now), title, maxShippingVnd, minOrderVnd }, 7, now);
  }
  if (prize.kind === 'voucher') {
    const { percent: discountPercent, maxDiscountVnd, minOrderVnd } = prize;
    const terms = { code: codeOf('WVC', userId, now), title, discountPercent, maxDiscountVnd, minOrderVnd };
    return couponFor(userId, terms, 7, now);
  }
  return null;
};
