import { discountedPriceVnd } from '@mu/domain';
import { describe, expect, it } from 'vitest';
import { assertSale, discountPercentOf, expectedProfit } from '#modules/catalog/parts/policies/part-price.policy.js';
import {
  assertConsistent,
  assertMayChange,
  changedFields,
  type IPartSheet,
} from '#modules/catalog/parts/policies/part-sheet.js';
import {
  assertPublishable,
  assertStatusChange,
  shownStatusOf,
} from '#modules/catalog/parts/policies/part-status.policy.js';

const SHEET: IPartSheet = {
  sku: 'UM-DL-VK-0001',
  name: 'Kiếm',
  status: 'draft',
  categoryId: 1,
  extraCategoryIds: [],
  compatibility: [{ modelId: 1, status: 'confirmed', note: null }],
  compatibilityNote: null,
  conditionId: 1,
  defect: null,
  source: 'purchase',
  sourceNote: null,
  warehouseLocation: null,
  dimensions: null,
  joint: null,
  packaging: { lengthCm: 10, widthCm: 5, heightCm: 2, weightGram: 50, fragile: true, orientation: 'any' },
  description: null,
  imageUrl: '',
  images: [],
  listPriceVnd: 0,
  sale: null,
};
const reasonOf = (work: () => void): unknown => {
  try {
    work();
    return null;
  } catch (error) {
    return (error as { readonly reason?: string }).reason;
  }
};
const DAY = 86_400_000;
const [NOW, LATER] = [new Date(), new Date(Date.now() + DAY)];

describe('who may change what', () => {
  const staff = { isManager: false, isWarehouse: false };
  const mayChange = (fields: Parameters<typeof assertMayChange>[0], isDraft: boolean, rights = staff) =>
    reasonOf(() => {
      assertMayChange(fields, isDraft, rights);
    }) === null;

  it('keeps prices, sales, the SKU and the status for admins, also of a draft', () => {
    for (const field of ['listPriceVnd', 'sale', 'sku', 'status'] as const) {
      expect(mayChange([field], true)).toBe(false);
      expect(mayChange([field], false, { ...staff, isManager: true })).toBe(true);
    }
  });

  it('leaves photos, texts and models open once the part was on sale', () => {
    expect(mayChange(['images', 'imageUrl', 'description', 'compatibility', 'compatibilityNote'], false)).toBe(true);
    for (const field of ['name', 'categoryId', 'conditionId', 'source'] as const) {
      expect(mayChange([field], true)).toBe(true);
      expect(mayChange([field], false)).toBe(false);
    }
  });

  it('lets only the warehouse say where a part lies', () => {
    expect(mayChange(['warehouseLocation'], true)).toBe(false);
    expect(mayChange(['warehouseLocation'], false, { ...staff, isWarehouse: true })).toBe(true);
  });
});

it('sees what changed, whatever the order of the fields the database gives back', () => {
  const packaging = {
    orientation: 'any',
    fragile: true,
    weightGram: 50,
    heightCm: 2,
    widthCm: 5,
    lengthCm: 10,
  } as const;
  expect(changedFields(SHEET, { ...SHEET, packaging })).toEqual([]);
  expect(changedFields(SHEET, { ...SHEET, name: 'Đao', listPriceVnd: 1 })).toEqual(['name', 'listPriceVnd']);
});

it('refuses a category or model twice, and a condition without its words', () => {
  const [fit] = SHEET.compatibility;
  const wrong = [
    [{ extraCategoryIds: [1] }, 'PART_CATEGORY_TWICE'],
    [{ compatibility: [fit!, fit!] }, 'PART_MODEL_TWICE'],
    [{ compatibility: [{ modelId: 1, status: 'conditional', note: null }] }, 'PART_CONDITION_UNSAID'],
  ] as const;
  for (const [change, reason] of wrong)
    expect(
      reasonOf(() => {
        assertConsistent({ ...SHEET, ...change });
      }),
    ).toBe(reason);
});

describe('the status', () => {
  it('is sold out only for a part on sale without units', () => {
    expect(shownStatusOf('selling', 0)).toBe('sold_out');
    expect(shownStatusOf('selling', 1)).toBe('selling');
    for (const status of ['draft', 'hidden', 'discontinued'] as const) expect(shownStatusOf(status, 0)).toBe(status);
  });

  it('never goes back to a draft', () => {
    expect(
      reasonOf(() => {
        assertStatusChange('hidden', 'draft');
      }),
    ).toBe('PART_NOT_DRAFT');
  });

  it('is on sale only with a real photo, a price and the defect it has', () => {
    const part = { hasRealPhoto: true, listPriceVnd: 1000, isDefectRequired: false, defect: null };
    const refusal = (change: object) =>
      reasonOf(() => {
        assertPublishable({ ...part, ...change });
      });
    expect(refusal({})).toBeNull();
    expect(refusal({ hasRealPhoto: false })).toBe('PART_PHOTO_REQUIRED');
    expect(refusal({ listPriceVnd: 0 })).toBe('PART_PRICE_REQUIRED');
    expect(refusal({ isDefectRequired: true })).toBe('PART_DEFECT_REQUIRED');
  });
});

describe('the prices', () => {
  it.each([
    [150_000, 100_000],
    [99_999, 33_333],
    [1_234_567, 1_234_566],
    [7, 1],
  ])('%i on sale for %i is exactly that in the cart', (list, sale) => {
    expect(discountedPriceVnd(list, discountPercentOf(list, sale))).toBe(sale);
  });

  it('refuses a sale that is none, takes nearly everything off or ends before it starts', () => {
    const refusal = (sale: object) =>
      reasonOf(() => {
        assertSale(100_000, { priceVnd: 80_000, startsAt: NOW, endsAt: LATER, ...sale });
      });
    expect(refusal({})).toBeNull();
    expect(refusal({ priceVnd: 100_000 })).toBe('SALE_PRICE_TOO_HIGH');
    expect(refusal({ priceVnd: 9_999 })).toBe('SALE_PRICE_TOO_LOW');
    expect(refusal({ endsAt: NOW })).toBe('SALE_PERIOD');
  });

  it('tells the profit only when the cost is known', () => {
    expect(expectedProfit(150_000, 60_000)).toEqual({ grossProfitVnd: 90_000, marginBps: 6000 });
    expect(expectedProfit(0, 60_000)).toEqual({ grossProfitVnd: -60_000, marginBps: null });
    expect(expectedProfit(150_000, null)).toBeNull();
  });
});
