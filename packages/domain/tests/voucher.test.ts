import { describe, expect, it } from 'vitest';
import {
  DEFAULT_VOUCHER_POLICY,
  earnedPoints,
  evaluateCheckout,
  evaluateVoucher,
  type ICheckoutInput,
  type IVoucher,
  type IVoucherLine,
  listPriceVnd,
  memberTier,
  parseVoucherPolicy,
  voucherBuybackVnd,
} from '../src/index.js';

// Acceptance cases of the voucher rules v6.2 (TC01 to TC30); every other case is compared in legacy-parity.test.ts.
const line = (
  listPriceVnd: number,
  voucherBuybackVnd: number | null,
  changes: Partial<IVoucherLine> = {},
): IVoucherLine => ({
  sku: 'A',
  quantity: 1,
  listPriceVnd,
  regularPriceVnd: listPriceVnd,
  voucherBuybackVnd,
  isShopOwned: true,
  ...changes,
});
const percent = (percentBps: number, capVnd: number | null = null): IVoucher => ({
  percentBps,
  fixedVnd: null,
  capVnd,
  minimumOrderVnd: 0,
  cartType: 'any',
  eligibleSkus: null,
  excludedSkus: null,
  isGuarded: true,
});
const DIAMOND = memberTier(10_000).benefit;
const policy = DEFAULT_VOUCHER_POLICY;

describe('voucher buyback', () => {
  it.each([
    [99_999, null],
    [100_000, 0],
    [500_000, 400_000],
    [500_001, 300_001],
    [1_000_000, 800_000],
    [1_000_001, 750_001],
    [1_500_000, 1_250_000],
    [1_500_001, 1_150_001],
    [2_000_000, 1_650_000],
    [2_000_001, 1_550_001],
    [3_000_000, 2_550_000],
    [3_000_001, 2_500_001],
    [5_000_000, 4_500_000],
    [5_000_001, null],
  ])('derives the voucher buyback for member price %i', (memberVnd, expected) => {
    expect(voucherBuybackVnd(listPriceVnd(memberVnd), 'A', policy)).toBe(expected);
  });

  it('only uses the approved amount above five million for the matching SKU', () => {
    const approved = parseVoucherPolicy({ ...policy, buybackBySkuVnd: { A: 4_200_000 } });
    expect(voucherBuybackVnd(listPriceVnd(5_000_001), 'A', approved)).toBe(4_200_000);
    expect(voucherBuybackVnd(listPriceVnd(5_000_001), 'B', approved)).toBeNull();
    expect(voucherBuybackVnd(listPriceVnd(5_000_000), 'A', approved)).toBe(4_500_000);
    for (const price of [-1, 1.5, '500000'])
      expect(() => parseVoucherPolicy({ ...policy, buybackBySkuVnd: { A: price } })).toThrow();
  });

  it.each([true, false])('blocks missing buybacks but accepts zero (guarded %s)', (isGuarded) => {
    const check = (memberVnd: number) => {
      const listVnd = listPriceVnd(memberVnd);
      return evaluateVoucher({
        lines: [line(listVnd, voucherBuybackVnd(listVnd, 'A', policy))],
        voucher: { ...percent(1000), isGuarded },
        rank: null,
        giftVnd: 0,
        policy,
      });
    };
    expect(check(99_999).refusal).toBe('MISSING_DATA');
    expect(check(100_000).refusal).toBeNull();
    expect(check(5_000_001).refusal).toBe('MISSING_DATA');
  });
});

describe('voucher', () => {
  it.each([
    [555_556, 400_000, 500_000, 12, 86_560],
    [1_111_111, 800_000, 1_000_000, 25, 172_000],
    [1_666_667, 1_250_000, 1_500_000, 37, 208_560],
    [5_555_556, 4_500_000, 5_000_000, 125, 360_000],
  ])('10%% off %i at cost %i: pays %i, earns %i points, profit %i', (listVnd, costVnd, paidVnd, points, profitVnd) => {
    const result = evaluateVoucher({
      lines: [line(listVnd, costVnd)],
      voucher: percent(1000),
      rank: null,
      giftVnd: 0,
      policy,
    });
    expect(result).toMatchObject({
      refusal: null,
      voucherDiscountVnd: listVnd - paidVnd,
      earnedPoints: points,
      standardProfitVnd: profitVnd,
      plainProfitVnd: profitVnd,
    });
  });

  it('adds the rank benefit on the same list price only when 75% of the standard profit stays', () => {
    const kit12 = percent(1200, 500_000);
    const evaluate = (item: IVoucherLine) =>
      evaluateVoucher({ lines: [item], voucher: kit12, rank: DIAMOND, giftVnd: 0, policy });
    expect(evaluate(line(1_111_111, 800_000))).toMatchObject({
      isRankApplied: true,
      voucherDiscountVnd: 133_333,
      rankDiscountVnd: 22_222,
      stackProfitVnd: 129_796,
    });
    expect(evaluate(line(1_666_667, 1_250_000))).toMatchObject({
      refusal: null,
      rankRefusal: 'INSUFFICIENT_PROFIT_75',
      rankDiscountVnd: 0,
      voucherDiscountVnd: 200_000,
    });
  });

  it('measures a sale and a voucher together against the profit of the regular price', () => {
    const lines = [line(1_000_000, 800_000, { regularPriceVnd: 1_111_111 })];
    expect(evaluateVoucher({ lines, voucher: percent(1200), rank: null, giftVnd: 0, policy })).toMatchObject({
      refusal: 'INSUFFICIENT_PROFIT_80',
      standardProfitVnd: 172_000,
    });
  });
});

describe('checkout', () => {
  const input: ICheckoutInput = {
    lines: [line(1_111_111, 800_000)],
    voucher: percent(1000),
    campaignDiscountVnd: null,
    rank: null,
    freeShipping: { minimumOrderVnd: 500_000, maximumVnd: 30_000, isGuarded: true },
    shippingFeeVnd: 45_000,
    policy,
  };

  it.each([true, false])('refuses shipping without a standard buyback (guarded %s)', (isGuarded) => {
    expect(
      evaluateCheckout({
        ...input,
        lines: [line(6_000_000, null)],
        voucher: null,
        freeShipping: { minimumOrderVnd: 0, maximumVnd: 30_000, isGuarded },
      }),
    ).toMatchObject({
      shippingDiscountVnd: 0,
      freeShippingRefusal: 'MISSING_DATA',
    });
  });

  it.each([true, false])(
    'keeps a scoped discount but blocks free shipping on unpriced goods (guarded %s)',
    (isGuarded) => {
      const result = evaluateCheckout({
        ...input,
        lines: [...input.lines, line(6_000_000, null, { sku: 'B' })],
        voucher: { ...percent(1000), eligibleSkus: ['A'] },
        freeShipping: { minimumOrderVnd: 0, maximumVnd: 30_000, isGuarded },
      });
      expect(result).toMatchObject({
        voucherDiscountVnd: 111_111,
        voucherRefusal: null,
        shippingDiscountVnd: 0,
        freeShippingRefusal: 'MISSING_DATA',
      });
    },
  );

  it('pays the shipping up to its limit and counts it as a cost', () => {
    const benefits = evaluateCheckout(input);
    expect(benefits).toMatchObject({ voucherDiscountVnd: 111_111, shippingDiscountVnd: 30_000 });
    expect(benefits.evaluation?.plainProfitVnd).toBe(142_000);
  });

  it('refuses free shipping rather than taking the rank benefit away', () => {
    expect(evaluateCheckout({ ...input, rank: DIAMOND })).toMatchObject({
      rankDiscountVnd: 22_222,
      shippingDiscountVnd: 0,
      freeShippingRefusal: 'INSUFFICIENT_PROFIT_75',
    });
  });

  it('takes the discount of a campaign code as given, without a rank benefit', () => {
    expect(
      evaluateCheckout({ ...input, voucher: null, campaignDiscountVnd: 50_000, rank: DIAMOND, freeShipping: null }),
    ).toMatchObject({ voucherDiscountVnd: 50_000, rankDiscountVnd: 0 });
  });
});

it('gives one point per whole 40,000 VND', () => {
  expect([-5, 0, 39_999, 40_000, 119_999].map(earnedPoints)).toEqual([0, 0, 0, 1, 2]);
});
