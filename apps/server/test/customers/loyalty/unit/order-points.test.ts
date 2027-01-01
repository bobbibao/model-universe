import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { IOrderLedgerEntry } from '#modules/customers/loyalty/domain/points/ledger-entry.js';
import {
  type IPurchase,
  orderPointsEntry,
  returnControlDays,
} from '#modules/customers/loyalty/domain/points/order-points.policy.js';

const NOW = new Date('2026-12-23T03:00:00Z');
const RULE = { returnControlDays: 7, policyVersion: 3 };
const purchase = (changes: Partial<IPurchase> = {}): IPurchase => ({
  orderId: 5,
  customerUserId: 7,
  isCompleted: true,
  deliveredAt: new Date('2026-12-16T03:00:00Z'),
  subtotalVnd: 1_000_000,
  discountVnd: 100_000,
  refundedVnd: 0,
  isDisputed: false,
  ...changes,
});
const entryOf = (changes: Partial<IPurchase> = {}, entries: readonly IOrderLedgerEntry[] = []) =>
  orderPointsEntry(purchase(changes), entries, 'GOLD', RULE, NOW);
const first = (lifetimeDelta: number, details: object = { ruleVersion: 'v6.2', tier: 'GOLD' }): IOrderLedgerEntry => ({
  sourceReference: 'order:5',
  lifetimeDelta,
  details: { orderId: 5, ...details },
});

describe('the points of an order', () => {
  it('are one per whole 40,000 VND paid for goods, once the days of return control have passed', () => {
    expect(entryOf()).toMatchObject({
      userId: 7,
      sourceReference: 'order:5',
      kind: 'earn',
      balanceDelta: 22,
      lifetimeDelta: 22,
      usedDelta: 0,
      policyVersion: 3,
      details: { orderId: 5, eligibleVnd: 900_000, tier: 'GOLD', ruleVersion: 'v6.2' },
    });
  });

  it.each([
    ['is not completed', { isCompleted: false }],
    ['is still in return control', { deliveredAt: new Date('2026-12-16T03:00:01Z') }],
    ['has an open return', { isDisputed: true }],
  ])('wait while the order %s', (_name, changes) => {
    expect(entryOf(changes)).toBeNull();
  });

  it('are recorded even when there are none, so that the order is done', () => {
    expect(entryOf({ subtotalVnd: 139_999 })).toMatchObject({ sourceReference: 'order:5', balanceDelta: 0 });
  });

  it('go down after a refund, also during another dispute, and only once', () => {
    const refunded = { refundedVnd: 500_000, isDisputed: true };
    const reversal = entryOf(refunded, [first(22)]);
    expect(reversal).toMatchObject({ sourceReference: 'order:5:net:400000', kind: 'reverse', balanceDelta: -12 });
    expect(entryOf(refunded, [first(22), reversal!])).toBeNull();
  });

  it('keep the tier rule of October 2026 for an order rewarded with it', () => {
    // 900,000 VND gave 22 × 1.3 = 28 points; 400,000 VND give 13.
    expect(entryOf({ refundedVnd: 500_000 }, [first(28, { tier: 'GOLD' })])).toMatchObject({
      balanceDelta: -15,
      details: { tier: 'GOLD', ruleVersion: 'marketplace_v1' },
    });
  });

  it('end where the money that stayed with the shop ends, whatever the refunds', async () => {
    const refunds = fc.array(fc.nat(400_000), { maxLength: 8 });
    await fc.assert(
      fc.property(refunds, (amounts) => {
        const entries: IOrderLedgerEntry[] = [];
        let refundedVnd = 0;
        for (const amountVnd of [0, ...amounts]) {
          refundedVnd += amountVnd;
          const entry = entryOf({ refundedVnd }, entries);
          if (entry) entries.push(entry);
        }
        const points = entries.reduce((sum, { lifetimeDelta }) => sum + lifetimeDelta, 0);
        expect(points).toBe(Math.floor(Math.max(0, 900_000 - refundedVnd) / 40_000));
        expect(new Set(entries.map(({ sourceReference }) => sourceReference)).size).toBe(entries.length);
      }),
    );
  });
});

it.each([
  [{ returnControlDays: 0 }, 0],
  [{ returnControlDays: 30 }, 30],
  [{ returnControlDays: 31 }, 30],
  [{ returnControlDays: 1.5 }, 30],
  [{ returnControlDays: '7' }, 30],
  [{}, 30],
])('waits, with the policy %j, for %i days', (settings, days) => {
  expect(returnControlDays(settings)).toBe(days);
});
