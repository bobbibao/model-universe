import { describe, expect, it } from 'vitest';
import { addPartSchema } from '#modules/catalog/parts/dto/part.dto.js';

const PART = { name: 'Kiếm', categoryId: 1, conditionId: 1, source: 'purchase' };
const isTaken = (change: object): boolean => addPartSchema.safeParse({ ...PART, ...change }).success;
const many = (length: number) => Array.from({ length }, (_, index) => index + 10);
const SALE = { priceVnd: 1, startsAt: '2027-01-01T00:00:00.000Z', endsAt: '2027-02-01T00:00:00.000Z' };
const BOX = { lengthCm: 1, widthCm: 1, heightCm: 1, weightGram: 1 };
const DEFECT = { place: 'Mũi', severity: 'light', effect: 'Xước' };

/**
 * The form of the admin site checks the same limits, in `part-draft.ts`: whoever changes one of these changes that file
 * and its test too. Otherwise the form sends what the api refuses, and nobody sees which field is wrong.
 */
describe('the limits of a part', () => {
  it.each([
    ['name', 255, (length: number) => ({ name: 'a'.repeat(length) })],
    ['sku', 64, (length: number) => ({ sku: 'A'.repeat(length) })],
    ['dimensions', 255, (length: number) => ({ dimensions: 'a'.repeat(length) })],
    ['joint', 255, (length: number) => ({ joint: 'a'.repeat(length) })],
    ['warehouseLocation', 120, (length: number) => ({ warehouseLocation: 'a'.repeat(length) })],
    ['sourceNote', 20_000, (length: number) => ({ sourceNote: 'a'.repeat(length) })],
    ['compatibilityNote', 20_000, (length: number) => ({ compatibilityNote: 'a'.repeat(length) })],
    ['description', 20_000, (length: number) => ({ description: 'a'.repeat(length) })],
    ['defect.place', 255, (length: number) => ({ defect: { ...DEFECT, place: 'a'.repeat(length) } })],
    ['defect.effect', 20_000, (length: number) => ({ defect: { ...DEFECT, effect: 'a'.repeat(length) } })],
    ['extraCategoryIds', 20, (length: number) => ({ extraCategoryIds: many(length) })],
    [
      'compatibility',
      100,
      (length: number) => ({ compatibility: many(length).map((modelId) => ({ modelId, status: 'confirmed' })) }),
    ],
    ['listPriceVnd', 2_147_483_647, (listPriceVnd: number) => ({ listPriceVnd })],
    ['sale.priceVnd', 2_147_483_647, (priceVnd: number) => ({ sale: { ...SALE, priceVnd } })],
    ['stock.unitCostVnd', 2_147_483_647, (unitCostVnd: number) => ({ stock: { quantity: 1, unitCostVnd } })],
    ['packaging.lengthCm', 200, (lengthCm: number) => ({ packaging: { ...BOX, lengthCm } })],
    ['packaging.weightGram', 50_000, (weightGram: number) => ({ packaging: { ...BOX, weightGram } })],
  ])('%s: %i', (_field, limit, change) => {
    expect([isTaken(change(limit)), isTaken(change(limit + 1))]).toEqual([true, false]);
  });

  it('takes a SKU of letters without marks, digits and "-"', () => {
    for (const sku of ['kiem-01', ' KIEM-01 ', 'UM-DL-VK-0001']) expect(isTaken({ sku })).toBe(true);
    for (const sku of ['KIEM 01', 'KIẾM-01', 'KIEM_01', 'KIEM.01', 'KIEM-', 'A--B', ''])
      expect(isTaken({ sku })).toBe(false);
  });
});
