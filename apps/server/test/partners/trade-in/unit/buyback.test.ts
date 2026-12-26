import { describe, expect, it } from 'vitest';
import { estimateBuyback } from '#modules/partners/trade-in/domain/buybacks/buyback-price.policy.js';
import {
  Buyback,
  type IBuybackProps,
  type IBuybackSubmission,
  type IFinalOffer,
} from '#modules/partners/trade-in/domain/buybacks/buyback.entity.js';
import type { ITradeInAsset } from '#modules/partners/trade-in/domain/shared/trade-in-asset.js';

const NOW = new Date('2026-12-01T00:00:00Z');
const asset: ITradeInAsset = {
  name: 'MG mẫu',
  modelCode: 'MG-1',
  version: 'Thường',
  assemblyState: 'assembled',
  boxCondition: 'Đủ',
  accessories: 'Đủ',
  defects: 'Không',
  repairHistory: 'Không',
};
const submission: IBuybackSubmission = {
  userId: 1,
  requestKey: 'key',
  requestDigest: 'digest',
  asset,
  declaredIssues: [],
  estimate: estimateBuyback(2_500_000, [], { isApproved: true }),
  conditionCase: null,
  conditionCaseStatus: 'resolved',
  referenceProductId: null,
  referenceCondition: 'new',
};
const submit = (changed: Partial<IBuybackSubmission> = {}) =>
  Buyback.submit(1, { ...submission, ...changed }, { missingEvidence: [], tradeItem: null }, NOW);
const inState = (changes: Partial<IBuybackProps>) => Buyback.restore({ ...submit().props, ...changes });
const finalOffer: IFinalOffer = {
  amountVnd: null,
  details: 'Sau kiểm hàng',
  inspectedIssues: [],
  hasSeriousDamage: false,
  isConditionConfirmed: false,
  isPriceApprovedNow: false,
  tradeItem: null,
};
const inspected = (changes: Partial<IBuybackProps> = {}) =>
  inState({ status: 'inspecting', inspection: 'Đúng như ảnh', ...changes });

describe('a final offer', () => {
  it('is the amount of the rule unless an admin chose another one', () => {
    expect(inspected().offerFinal(finalOffer).offer).toMatchObject({ amountVnd: 2_075_000, basis: 'formula' });
    const chosen = inspected().offerFinal({ ...finalOffer, amountVnd: 1_000_000 });
    expect(chosen.offer).toMatchObject({ amountVnd: 1_000_000, basis: 'manual' });
  });

  it('needs an admin when the inspection found an issue or serious damage', () => {
    for (const found of [
      { inspectedIssues: [{ type: 'broken_part', quantity: 1, description: '' }] as const },
      { hasSeriousDamage: true },
    ])
      expect(() => inspected().offerFinal({ ...finalOffer, ...found })).toThrow('An admin has to price this unit.');
  });

  it('uses a price that was approved after the first quote', () => {
    const estimate = estimateBuyback(2_500_000, [], { isApproved: false });
    expect(() => inspected({ estimate }).offerFinal(finalOffer)).toThrow('An admin has to price this unit.');
    const { offer } = inspected({ estimate }).offerFinal({ ...finalOffer, isPriceApprovedNow: true });
    expect(offer.amountVnd).toBe(2_075_000);
  });

  it('keeps the older rule a request was quoted with', () => {
    const estimate = { ...submission.estimate, ruleVersion: 'buyback-5.0', baseDeductionVnd: 450_000 };
    const oneIssue = { inspectedIssues: [{ type: 'broken_part', quantity: 1, description: '' }] as const };
    const { offer } = inspected({ estimate }).offerFinal({ ...finalOffer, ...oneIssue });
    expect(offer.amountVnd).toBe(2_500_000 - 450_000 - 50_000);
  });
});

describe('a step', () => {
  it.each<[string, (buyback: Buyback) => void]>([
    [
      'accept',
      (buyback) => {
        buyback.accept();
      },
    ],
    [
      'send the unit',
      (buyback) => {
        buyback.sendItem('VD-1', 1);
      },
    ],
    [
      'receive the unit',
      (buyback) => {
        buyback.receive('Đúng');
      },
    ],
    [
      'settle',
      (buyback) => {
        buyback.settle(2_075_000, NOW);
      },
    ],
    [
      'send the unit back',
      (buyback) => {
        buyback.dispatchReturn('VD-2');
      },
    ],
  ])('to %s is refused for a new request', (_, take) => {
    const buyback = submit();
    expect(() => {
      take(buyback);
    }).toThrow();
    expect(buyback.props).toEqual(submit().props);
  });

  it('makes a new version, and a settled request takes no more money', () => {
    const buyback = inState({
      status: 'awaiting_payout',
      finalOffer: { amountVnd: 500_000, details: '', basis: 'manual' },
    });
    expect(() => buyback.settle(499_999, NOW)).toThrow('Pay the exact accepted amount');
    expect(buyback.settle(500_000, NOW)).toEqual({ amountVnd: 500_000, direction: 'shop_pays' });
    expect(buyback.props).toMatchObject({ status: 'completed', version: 1, ownershipTransferredAt: NOW });
    expect(() => buyback.settle(500_000, NOW)).toThrow('Pay the exact accepted amount');
    expect(() => buyback.cancel('Đổi ý')).toThrow('can no longer be cancelled');
  });

  it('cancels a request without a unit, and sends a unit back first', () => {
    const early = submit();
    early.cancel('Đổi ý');
    expect(early.props.status).toBe('cancelled');
    const late = inspected();
    late.cancel('Đổi ý');
    expect(late.props.status).toBe('returning');
  });

  it('becomes only the product of its own model', () => {
    const buyback = inState({
      status: 'completed',
      finalOffer: { amountVnd: 500_000, details: '', basis: 'manual' },
    });
    expect(() => {
      buyback.assertBecomes({ id: 5, modelCode: 'MG-2' });
    }).toThrow('same model');
    expect(() => {
      buyback.assertBecomes({ id: 5, modelCode: 'MG-1' });
    }).not.toThrow();
  });
});
