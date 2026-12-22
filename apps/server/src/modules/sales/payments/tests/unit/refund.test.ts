import { describe, expect, it } from 'vitest';
import { type IBankPayout, Refund, type RefundStatus } from '../../domain/refund.js';

const NOW = new Date('2026-12-22T10:00:00.000Z');
const refund = (status: RefundStatus = 'approved') =>
  Refund.restore({
    id: 1,
    version: 1,
    purpose: 'purchase_refund',
    entityId: 7,
    amountVnd: 200_000,
    status,
    requestedByUserId: 1,
    approvedByUserId: 9,
    reason: 'Cancelled order',
    accountHash: 'hash',
    externalReference: null,
    eventId: null,
    completedAt: null,
    history: [{ action: 'approved', at: '2026-12-21T10:00:00.000Z', by: 9 }],
  });
const payout: IBankPayout = {
  isSucceeded: true,
  amountVnd: 200_000,
  accountHash: 'hash',
  externalReference: 'BANK-REF-0001',
  eventId: 'event-1',
};

describe('Refund.confirm', () => {
  it('completes an approved refund and keeps its history', () => {
    const confirmed = refund();
    expect(confirmed.confirm(payout, NOW)).toBe(true);
    expect(confirmed.props).toMatchObject({
      status: 'completed',
      version: 2,
      externalReference: 'BANK-REF-0001',
      eventId: 'event-1',
      completedAt: NOW,
    });
    expect(confirmed.props.history.map(({ action }) => action)).toEqual(['approved', 'provider_confirmed']);
  });

  it('changes nothing when the same transfer is confirmed again, also as another event', () => {
    const confirmed = refund();
    confirmed.confirm(payout, NOW);
    const completed = confirmed.props;
    expect(confirmed.confirm({ ...payout, eventId: 'event-2' }, new Date())).toBe(false);
    expect(confirmed.props).toBe(completed);
  });

  it.each([{ externalReference: 'BANK-REF-0002' }, { amountVnd: 1 }, { accountHash: 'other' }])(
    'refuses another transfer for a completed refund: %o',
    (other) => {
      const confirmed = refund();
      confirmed.confirm(payout, NOW);
      expect(() => confirmed.confirm({ ...payout, ...other }, NOW)).toThrow('completed with another transfer');
    },
  );

  it.each<RefundStatus>(['requested', 'rejected', 'reconciliation'])('refuses a refund that is %s', (status) => {
    expect(() => refund(status).confirm(payout, NOW)).toThrow('does not match an approved refund');
  });

  it.each([{ amountVnd: 199_999 }, { accountHash: 'other' }, { isSucceeded: false }])(
    'refuses a payout that differs from what was approved: %o',
    (other) => {
      const approved = refund();
      expect(() => approved.confirm({ ...payout, ...other }, NOW)).toThrow('does not match an approved refund');
      expect(approved.props.status).toBe('approved');
    },
  );
});
