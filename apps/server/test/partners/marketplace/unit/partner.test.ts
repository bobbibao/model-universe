import { describe, expect, it } from 'vitest';
import {
  Partner,
  PARTNER_STATUSES,
  type PartnerDecision,
  type PartnerStatus,
} from '#modules/partners/marketplace/domain/partners/partner.entity.js';

const now = new Date('2026-01-02T03:04:05.000Z');
const later = new Date('2026-02-02T03:04:05.000Z');
const application = {
  legalName: 'Nguyễn Văn Mẫu',
  displayName: 'Tiệm Mẫu',
  phone: '0901234567',
  pickupAddress: '12 Đường Mẫu',
  experience: 'Có',
  bankName: 'Mẫu',
  bankAccount: '0012345678',
  accountHolder: 'MAU',
};
const request = { userId: 1, requestKey: 'key-1', application, evidenceIds: [2, 1] };
const limits = { maxListings: 3, maxListingValueVnd: 500_000 };
const newBank = { bankName: 'Mới', bankAccount: '99998888', accountHolder: 'MAU' };

const applied = () => Partner.apply(1, request, now);
const verified = () => {
  const partner = applied();
  partner.decide({ action: 'verify', limits }, now);
  return partner;
};

it('an application is the same for the same key and content, in any order of its documents', () => {
  expect(() => {
    applied().assertSameRequest({ ...request, evidenceIds: [1, 2] });
  }).not.toThrow();
  expect(() => {
    applied().assertSameRequest({ ...request, requestKey: 'key-2' });
  }).toThrow('already exists');
  expect(() => {
    applied().assertSameRequest({ ...request, evidenceIds: [1] });
  }).toThrow('already exists');
});

it.each<[PartnerDecision, PartnerStatus[], PartnerStatus]>([
  [{ action: 'request_changes' }, ['submitted'], 'changes_requested'],
  [{ action: 'verify', limits }, ['submitted'], 'verified'],
  [{ action: 'reject' }, ['submitted'], 'rejected'],
  [{ action: 'restrict', limits }, ['verified'], 'restricted'],
  [{ action: 'suspend' }, ['verified', 'restricted'], 'suspended'],
  [{ action: 'restore', limits }, ['restricted', 'suspended'], 'verified'],
  [{ action: 'close' }, ['submitted', 'changes_requested', 'rejected'], 'closed'],
])('the decision %j is possible from %j', (decision, from, to) => {
  for (const status of PARTNER_STATUSES) {
    const partner = Partner.restore({ ...applied().props, status });
    if (from.includes(status)) {
      partner.decide(decision, now);
      expect(partner.props).toMatchObject({ status: to, version: 2 });
    } else
      expect(() => {
        partner.decide(decision, now);
      }).toThrow('unavailable');
  }
});

it('a seller may sell only while verified or restricted, with identity and account checked', () => {
  expect(applied().canSell).toBe(false);
  expect(verified()).toMatchObject({ canSell: true, isActive: true, limits });
  expect(Partner.restore({ ...verified().props, identityVerifiedAt: null }).canSell).toBe(false);
  expect(Partner.restore({ ...verified().props, status: 'suspended' }).canSell).toBe(false);
});

describe('another payout account', () => {
  it('stops selling, and is used only after an admin verified it', () => {
    const partner = verified();
    partner.requestBankChange(newBank, [3], 'Đổi', later);
    expect(partner).toMatchObject({ canSell: false, isActive: true });
    expect(partner.payoutAccount.bankAccount).toBe(application.bankAccount);
    expect(() => {
      partner.requestBankChange(newBank, [3], 'Đổi', later);
    }).toThrow('current seller review');
    expect(() => {
      partner.decide({ action: 'restrict', limits }, later);
    }).toThrow('bank review');
    partner.decideBankChange(true, later);
    expect(partner.props).toMatchObject({ bankVerifiedAt: later, pendingBankChange: null });
    expect(partner.payoutAccount).toEqual(newBank);
    expect(partner.props.application.legalName).toBe(application.legalName);
  });

  it('that is refused gives the old one back with its date', () => {
    const partner = verified();
    partner.requestBankChange(newBank, [3], 'Đổi', later);
    partner.decideBankChange(false, later);
    expect(partner).toMatchObject({ canSell: true, props: { application, bankVerifiedAt: now } });
    expect(() => {
      partner.decideBankChange(true, later);
    }).toThrow('No bank change');
  });

  it('must differ, and needs a verified seller', () => {
    expect(() => {
      verified().requestBankChange(application, [3], 'x', now);
    }).toThrow('other than the current');
    expect(() => {
      applied().requestBankChange(newBank, [3], 'x', now);
    }).toThrow('current seller review');
  });
});

it('a revision starts the review again', () => {
  const partner = applied();
  partner.decide({ action: 'request_changes' }, now);
  partner.revise({ ...application, phone: '0911111111' }, [5]);
  expect(partner.props).toMatchObject({ status: 'submitted', version: 3, evidenceIds: [5] });
  expect(() => {
    verified().revise(application, [5]);
  }).toThrow('cannot be revised');
});

it('a seller closes an established profile only', () => {
  const partner = verified();
  partner.closeBySeller();
  expect(partner).toMatchObject({ isActive: false, props: { status: 'closed' } });
  expect(() => {
    applied().closeBySeller();
  }).toThrow('current seller review');
});
