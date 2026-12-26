import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  Guarantee,
  guaranteeMemo,
  type IRecordedGuaranteeTransfer,
  isGuaranteeReplay,
} from '#modules/partners/marketplace/domain/guarantees/guarantee.entity.js';
import {
  type IMarketplacePolicy,
  quoteGuarantee,
} from '#modules/partners/marketplace/domain/guarantees/guarantee.policy.js';

const policy = (guaranteeRounding: unknown, guaranteeBasisPoints: unknown = 1000): IMarketplacePolicy => ({
  id: 7,
  version: 3,
  settings: { guaranteeRounding, guaranteeBasisPoints },
});
const required = (rounding: string, priceVnd: number, stock = 1) =>
  quoteGuarantee(policy(rounding), { priceVnd, stock })?.requiredVnd;

describe('quoteGuarantee', () => {
  it.each([
    [150_000, 15_000, 15_000, 15_000],
    [150_001, 15_001, 15_000, 15_000],
    [150_005, 15_001, 15_000, 15_001],
    [150_009, 15_001, 15_000, 15_001],
  ])('of %i VND is %i rounded up, %i rounded down and %i to the nearest', (priceVnd, up, down, nearest) => {
    expect(required('ceil', priceVnd)).toBe(up);
    expect(required('floor', priceVnd)).toBe(down);
    expect(required('nearest', priceVnd)).toBe(nearest);
  });

  it('counts every unit, and stays within one dong of 10%', async () => {
    expect(required('ceil', 100_001, 3)).toBe(30_001);
    await fc.assert(
      fc.property(
        fc.integer({ min: 10, max: 2_000_000 }),
        fc.integer({ min: 1, max: 1000 }),
        fc.constantFrom('ceil', 'floor', 'nearest'),
        (priceVnd, stock, rounding) => {
          const requiredVnd = required(rounding, priceVnd, stock)!;
          expect(Number.isInteger(requiredVnd)).toBe(true);
          expect(Math.abs(requiredVnd * 10 - priceVnd * stock)).toBeLessThan(10);
        },
      ),
    );
  });

  it('is unknown without a policy the owner approved with exactly 10% and a rounding', () => {
    const offer = { priceVnd: 150_000, stock: 1 };
    expect(quoteGuarantee(null, offer)).toBeNull();
    expect(quoteGuarantee(policy('ceil', 900), offer)).toBeNull();
    expect(quoteGuarantee(policy('toString'), offer)).toBeNull();
  });

  it('refuses a listing without a positive guarantee, or worth more than the ledger holds', () => {
    expect(() => {
      required('floor', 9);
    }).toThrow('positive guarantee');
    expect(() => {
      required('ceil', 2_000_000_000, 2);
    }).toThrow('listing value');
    expect(() => {
      required('ceil', 150_000, 0);
    }).toThrow('listing value');
  });
});

const terms = {
  ...quoteGuarantee(policy('ceil'), { priceVnd: 150_000, stock: 1 })!,
  bank: { bankName: 'Mẫu', bankAccount: '001', accountHolder: 'MAU' },
  priceVnd: 150_000,
  quantity: 1,
  sku: 'MU-P1-X',
  acceptedAt: '2026-01-01T00:00:00.000Z',
};
const transfer = (kind: 'receipt' | 'refund', amountVnd = 15_000): IRecordedGuaranteeTransfer => ({
  id: 1,
  guaranteeId: 1,
  kind,
  amountVnd,
  externalReference: 'FT-1',
  reason: '-',
  actorUserId: 9,
  createdAt: new Date(0),
});
const guarantee = (transfers: IRecordedGuaranteeTransfer[] = [], isCancelled = false) =>
  Guarantee.restore({
    id: 1,
    listingId: 2,
    partnerId: 3,
    listingVersion: 3,
    acceptedByUserId: 4,
    terms,
    createdAt: new Date(0),
    isCancelled,
    transfers,
  });

describe('a guarantee', () => {
  it('takes the exact amount once each way, and is open until it went back', () => {
    const [unpaid, paid] = [guarantee(), guarantee([transfer('receipt')])];
    const returned = guarantee([transfer('receipt'), transfer('refund')]);
    expect(
      [unpaid, paid, returned].map(({ heldVnd, isOpen, awaitsTransfer }) => [heldVnd, isOpen, awaitsTransfer]),
    ).toEqual([
      [0, true, true],
      [15_000, true, false],
      [0, false, false],
    ]);
    expect(() => {
      unpaid.assertTakes(transfer('receipt'));
    }).not.toThrow();
    expect(() => {
      unpaid.assertTakes(transfer('receipt', 14_999));
    }).toThrow('exact guarantee amount');
    expect(() => {
      unpaid.assertTakes(transfer('refund'));
    }).toThrow('before returning it');
    expect(() => {
      paid.assertTakes(transfer('receipt'));
    }).toThrow('once');
    expect(() => {
      paid.assertTakes(transfer('refund'));
    }).not.toThrow();
    expect(() => {
      returned.assertTakes(transfer('refund'));
    }).toThrow('once');
  });

  it('is withdrawn only while nothing was paid, and takes no money afterwards', () => {
    expect(() => {
      guarantee().assertCanCancel();
    }).not.toThrow();
    expect(() => {
      guarantee([transfer('receipt')]).assertCanCancel();
    }).toThrow('verified bank refund');
    const withdrawn = guarantee([], true);
    expect(withdrawn).toMatchObject({ isOpen: false, awaitsTransfer: false });
    expect(() => {
      withdrawn.assertTakes(transfer('receipt'));
    }).toThrow('withdrawn');
  });

  it('knows the same transfer again, and refuses its reference for anything else', () => {
    const recorded = transfer('receipt');
    expect(isGuaranteeReplay(null, 1, recorded)).toBe(false);
    expect(isGuaranteeReplay(recorded, 1, recorded)).toBe(true);
    expect(() => {
      isGuaranteeReplay(recorded, 2, recorded);
    }).toThrow('another transfer');
    expect(() => {
      isGuaranteeReplay(recorded, 1, transfer('refund'));
    }).toThrow('another transfer');
    expect(() => {
      isGuaranteeReplay(recorded, 1, transfer('receipt', 1));
    }).toThrow('another transfer');
  });

  it('is found on the bank statement by its memo', () => {
    expect(guaranteeMemo(12)).toBe('KQ12');
  });
});
