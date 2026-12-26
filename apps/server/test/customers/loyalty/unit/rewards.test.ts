import { describe, expect, it, vi } from 'vitest';
import { memberBalances } from '#modules/customers/loyalty/domain/points/member-balances.js';
import { pendingPoints } from '#modules/customers/loyalty/domain/points/order-points.policy.js';
import { type IRedemption, Redemption } from '#modules/customers/loyalty/domain/rewards/redemption.entity.js';
import { giftIdOf, isGiftAvailable, VOUCHER_REWARDS } from '#modules/customers/loyalty/domain/rewards/reward.policy.js';

describe('the reward table', () => {
  it('is the one of the shop today', async () => {
    const { LOYALTY_REWARDS } = await vi.importActual<{ LOYALTY_REWARDS: object[] }>(
      '../../../../../web-ecommerce/src/shared/loyalty-rules.ts',
    );
    const byKey = (rows: readonly object[]) => new Map(rows.map((row) => [(row as { key: string }).key, row]));
    expect(byKey(VOUCHER_REWARDS)).toEqual(byKey(LOYALTY_REWARDS));
    expect(VOUCHER_REWARDS).toHaveLength(LOYALTY_REWARDS.length);
  });

  it('reads gift keys strictly', () => {
    expect(['gift-12', 'gift-', 'gift-1x', 'fixed-60'].map(giftIdOf)).toEqual([12, null, null, null]);
  });

  it('gives away only own goods on sale and in stock', () => {
    const product = { partnerId: null, isSellable: true, stock: 1 };
    expect(isGiftAvailable(product)).toBe(true);
    for (const changes of [{ partnerId: 3 }, { isSellable: false }, { stock: 0 }])
      expect(isGiftAvailable({ ...product, ...changes })).toBe(false);
    expect(isGiftAvailable(undefined)).toBe(false);
  });
});

describe('balances', () => {
  it('show points spent before a refund as a debt', () => {
    expect(memberBalances({ balance: -5, lifetime: 150, used: 60 })).toMatchObject({
      available: 0,
      debt: 5,
      tier: { name: 'BRONZE', points: 150 },
    });
  });
});

describe('points a member waits for', () => {
  const now = new Date('2026-12-23T00:00:00Z');
  const policy = { settings: { returnControlDays: 7 }, firstApprovedAt: new Date('2026-12-01T00:00:00Z') };
  const purchase = {
    orderId: 1,
    status: 'DELIVERED',
    paymentStatus: 'PAID',
    createdAt: now,
    deliveredAt: new Date('2026-12-20T00:00:00Z'),
    paidVnd: 900_000,
  } as const;

  it('come after the days of return control', () => {
    expect(pendingPoints(purchase, policy, now)).toMatchObject({
      status: 'RETURN_CONTROL',
      points: 22,
      creditsAt: new Date('2026-12-27T00:00:00Z'),
    });
    expect(pendingPoints({ ...purchase, status: 'SHIPPED' }, policy, now)).toMatchObject({ creditsAt: null });
  });

  it('are none for an order past those days, or without a policy at its time', () => {
    expect(pendingPoints({ ...purchase, deliveredAt: new Date('2026-12-16T00:00:00Z') }, policy, now)).toBeNull();
    expect(pendingPoints({ ...purchase, deliveredAt: new Date('2026-11-30T00:00:00Z') }, policy, now)).toBeNull();
    expect(pendingPoints(purchase, null, now)).toBeNull();
  });
});

describe('a gift', () => {
  const shipping = {
    recipientName: 'An',
    phone: '0901234567',
    address: '12 Lê Lợi',
    ward: null,
    district: null,
    city: 'Huế',
    note: null,
  };
  const gift = (changes: Partial<IRedemption> = {}) =>
    Redemption.restore({
      id: 1,
      userId: 7,
      requestKey: 'REQUEST-1',
      rewardKey: 'gift-1',
      pointsCost: 100,
      rewardSnapshot: {},
      couponId: null,
      giftProductId: 4,
      status: 'issued',
      shipping: null,
      fulfillmentReference: null,
      fulfilledByUserId: null,
      fulfilledAt: null,
      createdAt: new Date(),
      ...changes,
    });

  it('leaves only with an address, once', () => {
    const redemption = gift();
    expect(() => redemption.fulfill('GHN-1', 9, new Date())).toThrow('address');
    redemption.requestDelivery(shipping);
    expect(redemption.fulfill('GHN-1', 9, new Date())).toBe(true);
    expect(redemption.fulfill('GHN-1', 9, new Date())).toBe(false);
    expect(() => redemption.fulfill('GHN-2', 9, new Date())).toThrow('another reference');
    expect(() => {
      redemption.requestDelivery(shipping);
    }).toThrow('already');
  });

  it('is not a voucher', () => {
    expect(() => {
      gift({ giftProductId: null }).requestDelivery(shipping);
    }).toThrow('not found');
  });
});
