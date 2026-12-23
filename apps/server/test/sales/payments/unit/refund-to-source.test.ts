import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  isWithinPolicy,
  paidFrom,
  REFUND_TO_SOURCE_POLICY,
  shopDayStart,
} from '#modules/sales/payments/domain/refund-to-source.policy.js';
import { type IPaymentSource, resolveSourceAccount } from '#modules/sales/payments/domain/source-account.js';

const payment = (id: number, amountVnd: number, changed: Partial<IPaymentSource> = {}): IPaymentSource => ({
  id,
  amountVnd,
  bankBin: '970436',
  bankName: 'Vietcombank',
  accountNumber: '0071000123456',
  accountName: 'NGUYEN VAN KHACH',
  ...changed,
});

describe('resolveSourceAccount', () => {
  it('adds up the payments of the single account that paid', () => {
    expect(resolveSourceAccount([payment(1, 300_000), payment(2, 200_000)], 500_000)).toEqual({
      bankBin: '970436',
      bankName: 'Vietcombank',
      accountNumber: '0071000123456',
      accountName: 'NGUYEN VAN KHACH',
      paidVnd: 500_000,
      paymentSourceIds: [1, 2],
    });
  });

  it('does not take spaces in an account number for another account', () => {
    const spaced = payment(2, 100_000, { accountNumber: '0071 000 123 456' });
    expect(resolveSourceAccount([payment(1, 100_000), spaced], 200_000)).toMatchObject({
      accountNumber: '0071000123456',
    });
  });

  it.each<[string, IPaymentSource[], number]>([
    ['no_source', [], 1],
    ['missing_account', [payment(1, 100_000, { accountNumber: null })], 100_000],
    ['missing_account', [payment(1, 100_000, { bankBin: 'VCB' })], 100_000],
    ['several_accounts', [payment(1, 100_000), payment(2, 100_000, { accountNumber: '0071000999999' })], 200_000],
    ['several_accounts', [payment(1, 100_000), payment(2, 100_000, { bankBin: '970422' })], 200_000],
    // Part of the money came another way, such as a transfer staff verified.
    ['paid_less_than_refund', [payment(1, 100_000)], 150_000],
  ])('leaves %s to a person', (reason, payments, refundVnd) => {
    expect(resolveSourceAccount(payments, refundVnd)).toBe(reason);
  });
});

describe('the policy of the owner', () => {
  it('allows 2,000,000 VND per refund and 10,000,000 VND per day', () => {
    expect(REFUND_TO_SOURCE_POLICY).toMatchObject({ perRefundCapVnd: 2_000_000, dailyCapVnd: 10_000_000 });
    expect(isWithinPolicy(2_000_000, 0)).toBe(true);
    expect(isWithinPolicy(2_000_001, 0)).toBe(false);
    expect(isWithinPolicy(2_000_000, 8_000_000)).toBe(true);
    expect(isWithinPolicy(2_000_000, 8_000_001)).toBe(false);
    expect(isWithinPolicy(1, 10_000_000)).toBe(false);
    expect(isWithinPolicy(0, 0)).toBe(false);
  });

  it('never approves more than the daily limit, whatever arrives', () => {
    void fc.assert(
      fc.property(fc.array(fc.integer({ min: -10, max: 3_000_000 }), { maxLength: 60 }), (refunds) => {
        const totalVnd = refunds.reduce((sum, vnd) => (isWithinPolicy(vnd, sum) ? sum + vnd : sum), 0);
        expect(totalVnd).toBeLessThanOrEqual(REFUND_TO_SOURCE_POLICY.dailyCapVnd);
      }),
    );
  });

  it('counts the day in Vietnam', () => {
    expect(shopDayStart(new Date('2026-11-05T23:30:00Z')).toISOString()).toBe('2026-11-05T17:00:00.000Z');
    expect(shopDayStart(new Date('2026-11-05T16:59:00Z')).toISOString()).toBe('2026-11-04T17:00:00.000Z');
    expect(shopDayStart(new Date('2026-11-05T17:00:00Z')).toISOString()).toBe('2026-11-05T17:00:00.000Z');
  });
});

it('shows only the last four digits of the paying account', () => {
  const account = { bankBin: '970436', bankName: null, accountName: null, paidVnd: 1, paymentSourceIds: [1] };
  expect(paidFrom({ ...account, accountNumber: '0071000123456' }).maskedAccount).toBe('••••3456');
  expect(paidFrom({ ...account, accountNumber: '1234' }).maskedAccount).toBe('1234');
});
