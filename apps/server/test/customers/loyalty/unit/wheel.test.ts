import { expect, it } from 'vitest';
import { FIRST_PRIZES } from '#database/migrations/0011-wheel-prizes.js';
import {
  assertWheel,
  drawPrize,
  type IWheelPrizeTerms,
  prizeCoupon,
  rollsOf,
  WHEEL_LIMITS,
} from '#modules/customers/loyalty/domain/points/wheel.policy.js';
import { wheelPrizeTermsSchema } from '#modules/customers/loyalty/presentation/dto/wheel.dto.js';

const NOW = new Date('2026-12-23T18:00:00Z');
const WHEEL: readonly IWheelPrizeTerms[] = FIRST_PRIZES.map((prize) => ({ ...prize, validDays: 7, isActive: true }));

it('draws every prize as often as its weight says', () => {
  const drawn = new Map<string, number>();
  for (let roll = 0; roll < rollsOf(WHEEL); roll++) {
    const { label } = drawPrize(WHEEL, roll);
    drawn.set(label, (drawn.get(label) ?? 0) + 1);
  }
  expect([...drawn]).toEqual(FIRST_PRIZES.map(({ label, weight }) => [label, weight]));
  expect(() => drawPrize(WHEEL, rollsOf(WHEEL))).toThrow(RangeError);
});

it('writes a voucher or free shipping for as long as the prize says, and no coupon for the others', () => {
  const [points, , , shipping, voucher, , none] = WHEEL;
  expect(prizeCoupon(voucher!, 7, NOW)).toMatchObject({
    code: 'WVC261224-7',
    benefitType: 'discount',
    discountPercent: 3,
    maxDiscountVnd: 50_000,
    minOrderVnd: 500_000,
    isProfitGuarded: true,
    expiresAt: new Date('2026-12-30T18:00:00Z'),
  });
  expect(prizeCoupon({ ...shipping!, validDays: 2 }, 7, NOW)).toMatchObject({
    ...{ code: 'WFS261224-7', benefitType: 'freeship', expiresAt: new Date('2026-12-25T18:00:00Z') },
  });
  expect([points!, none!].map((prize) => prizeCoupon(prize, 7, NOW))).toEqual([null, null]);
});

it('has room for twelve prizes, not counting those that are off', () => {
  const many = Array.from({ length: WHEEL_LIMITS.activePrizes }, () => WHEEL[0]!);
  expect(() => {
    assertWheel([...many, { ...WHEEL[0]!, isActive: false }]);
  }).not.toThrow();
  expect(() => {
    assertWheel([...many, WHEEL[0]!]);
  }).toThrow('room for 12 prizes');
});

it('takes no prize above the limits of one spin', () => {
  const [points, , , shipping, voucher] = WHEEL;
  const isTaken = (terms: object) => wheelPrizeTermsSchema.safeParse(terms).success;
  expect(WHEEL.every(isTaken)).toBe(true);
  for (const wrong of [
    { ...points, weight: 0 },
    { ...points, label: ' ' },
    { ...points, validDays: 91 },
    { ...points, prize: { kind: 'points', points: 501 } },
    { ...voucher, prize: { ...voucher!.prize, percent: 26 } },
    { ...voucher, prize: { ...voucher!.prize, maxDiscountVnd: null } },
    { ...shipping, prize: { ...shipping!.prize, maxShippingVnd: 100_001 } },
  ])
    expect(isTaken(wrong)).toBe(false);
});
