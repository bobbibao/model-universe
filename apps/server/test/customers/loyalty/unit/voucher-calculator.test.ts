import { DEFAULT_VOUCHER_POLICY, evaluateVoucher } from '@mu/domain';
import * as fc from 'fast-check';
import { expect, it } from 'vitest';
import { voucherLimits } from '#modules/customers/loyalty/domain/coupons/voucher-calculator.policy.js';

const POLICY = DEFAULT_VOUCHER_POLICY;

it('gives the same limits for two goods at a member price of one million regardless of import price', () => {
  const products = [600_000, 850_000].map((importPriceVnd) => ({
    sku: `KIT-${importPriceVnd}`,
    listPriceVnd: 1_111_111,
    importPriceVnd,
  }));
  const [first, second] = products.map(({ listPriceVnd, sku }) => voucherLimits(listPriceVnd, sku, POLICY));
  expect(first).toEqual(second);
  expect(first).toMatchObject({
    memberPriceVnd: 1_000_000,
    voucherBuybackVnd: 800_000,
    standardProfitVnd: 172_000,
    maximumDiscountVnd: 146_631,
  });
});

it('finds the largest discount the profit checks accept, and not one dong more', async () => {
  const vnd = fc.integer({ min: 1, max: 20_000_000 });
  await fc.assert(
    fc.property(vnd, vnd, (listPriceVnd, customVnd) => {
      const limits = voucherLimits(listPriceVnd, '-', { ...POLICY, buybackBySkuVnd: { '-': customVnd } });
      if (listPriceVnd < 111_111) {
        expect(limits).toBeNull();
        return;
      }
      const { maximumDiscountVnd, minimumPaymentVnd, voucherBuybackVnd } = limits!;
      const isRefused = (fixedVnd: number) =>
        evaluateVoucher({
          lines: [
            {
              sku: '-',
              quantity: 1,
              listPriceVnd,
              regularPriceVnd: listPriceVnd,
              voucherBuybackVnd,
              isShopOwned: true,
            },
          ],
          voucher: {
            percentBps: 0,
            fixedVnd,
            capVnd: null,
            minimumOrderVnd: 0,
            cartType: 'any',
            eligibleSkus: null,
            excludedSkus: null,
            isGuarded: true,
          },
          rank: null,
          giftVnd: 0,
          policy: POLICY,
        }).refusal !== null;
      expect(minimumPaymentVnd).toBe(listPriceVnd - maximumDiscountVnd);
      if (maximumDiscountVnd > 0) expect(isRefused(maximumDiscountVnd)).toBe(false);
      expect(isRefused(maximumDiscountVnd + 1)).toBe(true);
    }),
  );
});

it('lists every rate from 8 to 25% with the tiers that fit on top', () => {
  // At 900,000 VND the shop earns 200,000 less 22 points of 1,120 VND each; a voucher alone must keep 80% of it.
  const { standardProfitVnd, minimumProfitVnd, maximumDiscountVnd, percents } = voucherLimits(1_000_000, '-', POLICY)!;
  expect({ standardProfitVnd, minimumProfitVnd, maximumDiscountVnd }).toEqual({
    standardProfitVnd: 175_360,
    minimumProfitVnd: 140_288,
    maximumDiscountVnd: 136_192,
  });
  expect(percents).toHaveLength(18);
  expect(percents.filter(({ isAllowed }) => isAllowed).at(-1)).toMatchObject({ percent: 13, discountVnd: 130_000 });
  expect(percents.find(({ percent }) => percent === 18)).toMatchObject({ discountVnd: 180_000, stacksWith: [] });
});
