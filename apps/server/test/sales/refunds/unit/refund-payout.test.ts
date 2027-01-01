import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { IProviderPayout, IProviderTransfer, PayoutState } from '#modules/sales/refunds/domain/payout.js';
import { type IRefundToSource, Refund } from '#modules/sales/refunds/domain/refund.entity.js';
import { autoApproval } from '#modules/sales/refunds/domain/refund-to-source.policy.js';

const NOW = new Date('2026-12-23T03:00:00.000Z');
const CUSTOMER = 1;
const STAFF = 9;
const REVIEWER = 10;
const terms: IRefundToSource = {
  purpose: 'purchase_refund',
  entityId: 7,
  amountVnd: 200_000,
  reason: 'Cancelled order',
  account: {
    bankBin: '970436',
    bankName: 'Vietcombank',
    accountNumber: '0071000123456',
    accountName: 'NGUYEN VAN KHACH',
    paidVnd: 200_000,
    paymentSourceIds: [3],
  },
  customerUserId: CUSTOMER,
  attempt: 1,
  staffUserId: null,
  autoApproval: autoApproval(500_000, NOW),
};
const automatic = () => Refund.toSource(12, terms, NOW);
const manual = () => Refund.toSource(12, { ...terms, staffUserId: STAFF, autoApproval: null }, NOW);
const approve = (refund: Refund) => {
  refund.decide({ isApproved: true, reason: 'Checked', reviewerUserId: REVIEWER, expectedVersion: 0 }, NOW);
  return refund;
};
const submitted = () => {
  const refund = automatic();
  refund.submitPayout(null, 0, NOW);
  return refund;
};
const reported = (refund: Refund, state: PayoutState, changed: Partial<IProviderTransfer> = {}): IProviderPayout => {
  const { referenceId, amountVnd, bankBin, accountNumber } = refund.payoutRequest;
  const transfer = { transactionId: 'tx-1', referenceId, amountVnd, bankBin, accountNumber, state };
  return { providerId: 'po-1', referenceId, transfers: [{ ...transfer, ...changed }] };
};
const actions = ({ props }: Refund) => props.history.map(({ action }) => action);

describe('Refund.toSource', () => {
  it('is approved by the policy, for the customer who paid', () => {
    const { props } = automatic();
    expect(props).toMatchObject({
      status: 'approved',
      approvedByUserId: null,
      requestedByUserId: CUSTOMER,
      requestKey: 'refund-to-source:purchase_refund:7:1',
      account: { bank: '970436', number: '0071000123456', holder: 'NGUYEN VAN KHACH' },
      paidFrom: { paymentSourceIds: [3], maskedAccount: '••••3456', paidVnd: 200_000 },
      autoApproval: { policy: 'refund_to_source_v1', autoTodayBeforeVnd: 500_000 },
    });
    expect(props.history).toEqual([
      { action: 'requested_to_source', at: NOW.toISOString() },
      { action: 'auto_approved', at: NOW.toISOString(), reason: 'refund_to_source_v1' },
    ]);
  });

  it('waits for a second person otherwise, never the one who started it', () => {
    const refund = manual();
    expect(refund.props).toMatchObject({ status: 'requested', autoApproval: null });
    expect(() => {
      refund.decide({ isApproved: true, reason: 'Me', reviewerUserId: STAFF, expectedVersion: 0 }, NOW);
    }).toThrow('Another authorized');
    expect(approve(refund).props.status).toBe('approved');
  });

  it.each([null, '', ' '])('names the holder when the bank reported %j', (accountName) => {
    const { props } = Refund.toSource(1, { ...terms, account: { ...terms.account, accountName } }, NOW);
    expect(props.account.holder).toBe('Chủ tài khoản đã thanh toán');
  });
});

describe('Refund.payoutRequest', () => {
  it('has the reference of today’s shop, so that a refund it started is never paid again', () => {
    const refund = automatic();
    const { purpose, entityId, amountVnd, accountHash, reason } = refund.props;
    // As `MoneyOperationsService.refundToSource` and `payoutPayload` compute it.
    const digest = createHash('sha256')
      .update(JSON.stringify({ purpose, entityId, amountVnd, accountHash, reason }))
      .digest('hex');
    expect(refund.payoutRequest).toEqual({
      referenceId: `MU-RF-12-${digest.slice(0, 16)}`,
      amountVnd: 200_000,
      description: 'MU hoan tien 12',
      bankBin: '970436',
      accountNumber: '0071000123456',
    });
  });

  it.each([{ bank: 'MB Bank' }, { number: '12 34' }])('refuses an old account payOS cannot pay: %o', (changed) => {
    const { props } = automatic();
    const old = Refund.restore({ ...props, account: { ...props.account, ...changed } });
    expect(() => {
      old.submitPayout(null, 0, NOW);
    }).toThrow('payOS needs the BIN');
    expect(old.props.payout).toBeNull();
  });
});

describe('Refund.submitPayout', () => {
  it('notes the request before payOS is asked', () => {
    const refund = submitted();
    expect(refund.props).toMatchObject({ version: 1, status: 'approved', payout: { state: 'SUBMITTING' } });
    expect(actions(refund).at(-1)).toBe('payos_submission_requested');
  });

  it('without a person sends only what the policy approved', () => {
    expect(() => {
      approve(manual()).submitPayout(null, 1, NOW);
    }).toThrow('without a person');
  });

  it('refuses an older version and a refund nobody approved', () => {
    expect(() => {
      automatic().submitPayout(REVIEWER, 1, NOW);
    }).toThrow('Review the approved refund');
    expect(() => {
      manual().submitPayout(REVIEWER, 0, NOW);
    }).toThrow('Review the approved refund');
  });
});

describe('Refund.recordPayout', () => {
  it('keeps an open payout approved and writes nothing new when nothing changed', () => {
    const refund = submitted();
    refund.recordPayout(reported(refund, 'PROCESSING'), null, NOW);
    const { version, history } = refund.props;
    const later = new Date(NOW.getTime() + 60_000);
    refund.recordPayout(reported(refund, 'PROCESSING'), null, later);
    expect(refund.props).toMatchObject({ version, history, status: 'approved' });
    expect(refund.props.payout).toMatchObject({ providerId: 'po-1', checkedAt: later.toISOString() });
  });

  it.each<PayoutState>(['FAILED', 'CANCELLED'])('closes the refund when payOS says %s', (state) => {
    const refund = submitted();
    refund.recordPayout(reported(refund, state), null, NOW);
    expect(refund.props).toMatchObject({ status: 'rejected', payout: { state } });
  });

  it.each<PayoutState>(['RECEIVED', 'PROCESSING', 'ON_HOLD', 'REVERSED', 'SUCCEEDED'])(
    'does not call the refund done or refused because of %s',
    (state) => {
      const refund = submitted();
      refund.recordPayout(reported(refund, state), null, NOW);
      expect(refund.props.status).toBe('approved');
    },
  );

  it.each<Partial<IProviderTransfer>>([
    { amountVnd: 200_001 },
    { bankBin: '970422' },
    { accountNumber: '999999' },
    { referenceId: 'MU-RF-1-other' },
  ])('refuses a transfer that is not the approved one: %o', (changed) => {
    const refund = submitted();
    expect(() => {
      refund.recordPayout(reported(refund, 'SUCCEEDED', changed), null, NOW);
    }).toThrow('not the approved refund');
    expect(refund.props.payout?.state).toBe('SUBMITTING');
  });

  it('refuses none or two transfers, and another payout', () => {
    const refund = submitted();
    const payout = reported(refund, 'SUCCEEDED');
    for (const wrong of [
      { ...payout, transfers: [] },
      { ...payout, transfers: [...payout.transfers, ...payout.transfers] },
      { ...payout, referenceId: 'other' },
    ])
      expect(() => {
        refund.recordPayout(wrong, null, NOW);
      }).toThrow('not the approved refund');
  });
});

describe('Refund.returnToReview', () => {
  it('leaves the decision to a person and frees the daily limit', () => {
    const refund = automatic();
    expect(refund.returnToReview('x'.repeat(400), NOW)).toBe(true);
    expect(refund.props).toMatchObject({ status: 'requested', version: 1, autoApproval: null });
    expect(refund.props.history.at(-1)).toMatchObject({ action: 'returned_to_review', reason: 'x'.repeat(300) });
  });

  it('never touches a refund payOS was asked to pay, or one a person approved', () => {
    for (const refund of [submitted(), approve(manual()), manual()]) {
      const { props } = refund;
      expect(refund.returnToReview('Off', NOW)).toBe(false);
      expect(refund.props).toBe(props);
    }
  });
});

describe('Refund.confirmByOwner', () => {
  const OWNER = 11;
  const transfer = { ownerUserId: OWNER, externalReference: 'FT26120001', eventId: 'owner:12', photos: [] };

  it.each([
    ['nobody approved', manual, OWNER],
    ['the policy approved', automatic, OWNER],
    ['a reviewer approved', () => approve(manual()), REVIEWER],
  ])('completes a refund %s', (_, create, approvedByUserId) => {
    const refund = create();
    expect(refund.confirmByOwner(transfer, NOW)).toBe(true);
    expect(refund.props).toMatchObject({ status: 'completed', approvedByUserId, externalReference: 'FT26120001' });
    expect(refund.confirmByOwner(transfer, NOW)).toBe(false);
  });

  it('leaves a refund alone that payOS may have paid', () => {
    const refund = submitted();
    const before = refund.props;
    expect(() => refund.confirmByOwner(transfer, NOW)).toThrow('may have left already');
    expect(refund.props).toBe(before);
  });
});
