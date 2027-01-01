import { describe, expect, it } from 'vitest';
import { accountHash } from '#modules/sales/refunds/domain/bank-account.js';
import {
  type IBankPayout,
  type IRefundRequest,
  Refund,
  type RefundStatus,
} from '#modules/sales/refunds/domain/refund.entity.js';

const NOW = new Date('2026-12-22T10:00:00.000Z');
const REQUESTER = 1;
const REVIEWER = 9;
const account = { bank: '970422', number: '0123456789', holder: 'NGUYEN VAN A' };
const request: IRefundRequest = {
  purpose: 'purchase_refund',
  entityId: 7,
  amountVnd: 200_000,
  reason: 'Cancelled order',
  account,
  requestKey: 'key-1',
  requestedByUserId: REQUESTER,
};
const refund = (status: RefundStatus = 'approved') =>
  Refund.restore({
    ...request,
    id: 1,
    version: 1,
    requestDigest: 'digest',
    status,
    approvedByUserId: REVIEWER,
    createdAt: NOW,
    accountHash: 'hash',
    externalReference: null,
    eventId: null,
    completedAt: null,
    history: [{ action: 'approved', at: '2026-12-21T10:00:00.000Z', by: REVIEWER }],
    paidFrom: null,
    autoApproval: null,
    payout: null,
  });
const payout: IBankPayout = {
  isSucceeded: true,
  amountVnd: 200_000,
  accountHash: 'hash',
  externalReference: 'BANK-REF-0001',
  eventId: 'event-1',
};

const requested = (changed: Partial<IRefundRequest> = {}, availableVnd = 200_000) =>
  Refund.request(1, { ...request, ...changed }, availableVnd, NOW);

describe('Refund.request', () => {
  it('waits for a reviewer', () => {
    expect(requested().props).toMatchObject({
      status: 'requested',
      version: 0,
      approvedByUserId: null,
      accountHash: accountHash(account),
      history: [{ action: 'requested', by: REQUESTER, at: NOW.toISOString() }],
    });
  });

  it('has the fingerprints of the first shop, so that its open refunds stay valid', () => {
    // Computed with the JSON that `MoneyOperationsService.request` hashes.
    expect(requested().props).toMatchObject({
      accountHash: '7f64917ac15ae360d6a5230c0f82bfe3f281272dc1cdcbb57fe2308ef11b0503',
      requestDigest: '73cc59762cb08c712278e8a4c255e8a654ec76c068b915cf2f7867c36177e18c',
    });
  });

  it.each([199_999, 200_001])('takes everything that is owed for a cancelled order, not %d', (amountVnd) => {
    expect(() => requested({ amountVnd })).toThrow('does not match what the shop still owes');
  });

  it('may take a part of what is owed for anything else, never more', () => {
    expect(requested({ purpose: 'hold_refund', amountVnd: 50_000 }).props.amountVnd).toBe(50_000);
    expect(() => requested({ purpose: 'hold_refund', amountVnd: 200_001 })).toThrow('still owes');
  });

  it.each([0, -1, 1.5, Number.NaN])('refuses the amount %d', (amountVnd) => {
    expect(() => requested({ purpose: 'hold_refund', amountVnd })).toThrow('positive whole VND');
  });

  it.each(['refund-to-source:purchase_refund:7:1', 'REFUND-TO-SOURCE:x', 'k'.repeat(129)])(
    'refuses the key %s',
    (requestKey) => {
      expect(() => requested({ requestKey })).toThrow('Invalid refund request key.');
    },
  );
});

describe('Refund.assertSameRequest', () => {
  it('accepts only the same request of the same person', () => {
    const stored = requested();
    expect(() => {
      stored.assertSameRequest({ ...request });
    }).not.toThrow();
    for (const other of [
      { amountVnd: 1 },
      { entityId: 8 },
      { reason: 'Other' },
      { account: { ...account, number: '9999' } },
      { requestedByUserId: 2 },
    ])
      expect(() => {
        stored.assertSameRequest({ ...request, ...other });
      }).toThrow('used for another refund');
  });
});

describe('Refund.decide', () => {
  const decision = { isApproved: true, reason: 'Checked', reviewerUserId: REVIEWER, expectedVersion: 0 };

  it.each([
    [true, 'approved'],
    [false, 'rejected'],
  ])('isApproved %s makes it %s and keeps who and why', (isApproved, status) => {
    const decided = requested();
    decided.decide({ ...decision, isApproved }, NOW);
    expect(decided.props).toMatchObject({ status, version: 1, approvedByUserId: REVIEWER });
    expect(decided.props.history.at(-1)).toEqual({
      action: status,
      by: REVIEWER,
      reason: 'Checked',
      at: NOW.toISOString(),
    });
  });

  it('needs a second person: neither who asked nor who started it', () => {
    expect(() => {
      requested().decide({ ...decision, reviewerUserId: REQUESTER }, NOW);
    }).toThrow('Another authorized');
    const startedByStaff = Refund.restore({
      ...requested().props,
      history: [{ action: 'requested_to_source', by: 5, at: NOW.toISOString() }],
    });
    expect(() => {
      startedByStaff.decide({ ...decision, reviewerUserId: 5 }, NOW);
    }).toThrow('Another authorized');
  });

  it('refuses a decision about an older version or a decided refund', () => {
    expect(() => {
      requested().decide({ ...decision, expectedVersion: 1 }, NOW);
    }).toThrow('latest refund request');
    for (const status of ['approved', 'rejected', 'completed'] as const)
      expect(() => {
        refund(status).decide({ ...decision, expectedVersion: 1 }, NOW);
      }).toThrow('latest refund request');
  });
});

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
