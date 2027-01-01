import { describe, expect, it } from 'vitest';
import { salePrice } from '#modules/catalog/pricing/domain/sale-price.policy.js';
import { unitCostVnd } from '#modules/catalog/pricing/domain/unit-cost.js';

const endsAt = new Date('2026-12-31T17:00:00Z');
const item = { id: 1, partnerId: null, listPriceVnd: 1_222_222, importPriceVnd: 900_000 };
const discount = (percent: number, campaignRef: string | null = null) => ({ percent, endsAt, campaignRef });

describe('sale price', () => {
  it('is the list price without a discount', () => {
    expect(salePrice(item, 900_000, [])).toEqual({
      salePriceVnd: 1_222_222,
      discountPercent: 0,
      discountEndsAt: null,
      saleEventId: null,
    });
  });

  it('uses the highest of the running discounts', () => {
    expect(salePrice(item, 900_000, [discount(5), discount(20), discount(10)])).toMatchObject({
      salePriceVnd: 977_778,
      discountPercent: 20,
      discountEndsAt: endsAt,
    });
  });

  it('skips a sale event that would break the profit floor by now', () => {
    const running = [discount(16, 'store-sale:4'), discount(12, 'store-sale:5')];
    expect(salePrice(item, 900_000, running)).toMatchObject({ discountPercent: 12, saleEventId: 5 });
    expect(salePrice(item, 0, running)).toMatchObject({ discountPercent: 0, saleEventId: null });
  });

  it('never puts the goods of a partner into a sale event', () => {
    expect(salePrice({ ...item, partnerId: 3 }, 100_000, [discount(10, 'store-sale:4')])).toMatchObject({
      salePriceVnd: 1_222_222,
    });
  });
});

describe('unit cost', () => {
  const profile = {
    buyInVnd: 800_000,
    repairVnd: 1,
    packagingVnd: 2,
    handlingVnd: 4,
    shippingSubsidyVnd: 8,
    fixedFeeVnd: 16,
    expectedReturnVnd: 32,
  };

  it('is the receipt price until a profile is approved', () => {
    expect(unitCostVnd(900_000, undefined)).toBe(900_000);
  });

  it('adds the extras to the higher of buy-in and receipt price', () => {
    expect(unitCostVnd(700_000, profile)).toBe(800_063);
    expect(unitCostVnd(900_000, profile)).toBe(900_063);
  });
});
