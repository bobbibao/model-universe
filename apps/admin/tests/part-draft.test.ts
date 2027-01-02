import { describe, expect, it } from 'vitest';
import type { PartCondition } from '../src/features/parts/utils/part';
import { EMPTY_PART, errorsOf, type IPartDraft } from '../src/features/parts/utils/part-draft';
import { problemsOf, refusedFieldsOf } from '../src/features/parts/utils/part-problems';
import { NO_PICTURES } from '../src/features/products/utils/pictures';
import { ApiProblem } from '../src/lib/api/api-problem';

const CONDITION: PartCondition = {
  ...{ id: 1, key: 'new_from_kit', name: 'Mới tháo bộ', nameEn: null },
  ...{ isNew: true, requiresDefect: false, isActive: true },
};
const PICTURES = { main: { url: '/uploads/a.webp' }, gallery: [] };
const PART: IPartDraft = {
  ...EMPTY_PART,
  ...{ name: 'Kiếm', categoryId: '2', conditionId: '1', listPriceVnd: 200_000, status: 'selling' },
};
const SALE = { salePriceVnd: 150_000, saleStartsAt: '2027-01-01T00:00', saleEndsAt: '2027-02-01T00:00' };
const DEFECT = { defectPlace: 'Mũi', defectSeverity: 'light', defectEffect: 'Xước' } as const;
const wrongIn = (change: Partial<IPartDraft>): string[] =>
  Object.keys(errorsOf({ ...PART, ...change }, PICTURES, [CONDITION], true));

/** The api has the same limits, see `part-limits.test.ts` there: what passes here must pass there. */
describe('the form of a part', () => {
  const many = (length: number) => Array.from({ length }, (_, index) => index + 10);

  it('takes everything at its limit', () => {
    const texts = { name: 'a'.repeat(255), dimensions: 'a'.repeat(255), joint: 'a'.repeat(255) };
    const long = { description: 'a'.repeat(20_000), sourceNote: 'a'.repeat(20_000) };
    expect(wrongIn({ ...texts, ...long, ...SALE, ...DEFECT, warehouseLocation: 'a'.repeat(120) })).toEqual([]);
    expect(wrongIn({ sku: 'A'.repeat(64), extraCategoryIds: many(20), lengthCm: '200', weightGram: '50000' })).toEqual(
      [],
    );
    expect(wrongIn({ listPriceVnd: 2_147_483_647, quantity: '99999', unitCostVnd: 2_147_483_647 })).toEqual([]);
  });

  it.each<[keyof IPartDraft, Partial<IPartDraft>]>([
    ['name', { name: 'a'.repeat(256) }],
    ['dimensions', { dimensions: 'a'.repeat(256) }],
    ['joint', { joint: 'a'.repeat(256) }],
    ['warehouseLocation', { warehouseLocation: 'a'.repeat(121) }],
    ['sourceNote', { sourceNote: 'a'.repeat(20_001) }],
    ['compatibilityNote', { compatibilityNote: 'a'.repeat(20_001) }],
    ['description', { description: 'a'.repeat(20_001) }],
    ['defectPlace', { ...DEFECT, defectPlace: 'a'.repeat(256) }],
    ['defectEffect', { ...DEFECT, defectEffect: 'a'.repeat(20_001) }],
    ['sku', { sku: 'A'.repeat(65) }],
    ['extraCategoryIds', { extraCategoryIds: many(21) }],
    [
      'models',
      { models: many(101).map((modelId) => ({ modelId, code: 'X', name: 'X', status: 'confirmed', note: '' })) },
    ],
    ['listPriceVnd', { listPriceVnd: 2_147_483_648 }],
    ['unitCostVnd', { quantity: '1', unitCostVnd: 2_147_483_648 }],
    ['quantity', { unitCostVnd: 100_000 }],
    ['lengthCm', { lengthCm: '12,5' }],
    ['weightGram', { weightGram: '50001' }],
    ['salePriceVnd', { ...SALE, salePriceVnd: 19_999 }],
    ['saleEndsAt', { ...SALE, saleEndsAt: '2027-13-45T00:00' }],
  ])('stops a wrong %s', (field, change) => {
    expect(wrongIn(change)).toEqual([field]);
  });

  it.each(['KIEM 01', 'KIẾM-01', 'KIEM_01', 'KIEM.01/2', 'KIEM-', 'A--B'])('stops the SKU "%s"', (sku) => {
    expect(wrongIn({ sku })).toEqual(['sku']);
  });

  it('needs a SKU only once the part has one', () => {
    expect(wrongIn({ sku: 'kiem-01' })).toEqual([]);
    expect(wrongIn({ sku: ' ' })).toEqual([]);
    expect(Object.keys(errorsOf(PART, PICTURES, [CONDITION]))).toEqual(['sku']);
  });
});

it('tells what is missing from what is wrong, in the order of the page', () => {
  const draft = { ...PART, name: ' ', listPriceVnd: null, sku: 'kiếm 01', lengthCm: '0' };
  const { missing, wrong } = problemsOf(errorsOf(draft, NO_PICTURES, [CONDITION], true), draft, NO_PICTURES);
  expect(missing.map(({ label }) => label)).toEqual(['Tên đồ lẻ', 'Ảnh chính', 'Giá bán']);
  expect(wrong.map(({ label }) => label)).toEqual(['SKU', 'Dài (cm)']);
});

it('finds the fields that the api refused', () => {
  const refused = (reason: string | undefined, paths: readonly string[] = []) =>
    Object.keys(
      refusedFieldsOf(
        new ApiProblem(new Response(null, { status: 400 }), {
          ...{ error: 'x', code: 'invalid_request', details: paths.map((path) => ({ path, message: 'x' })) },
          ...(reason !== undefined && { reason }),
        }),
      ),
    );
  const paths = ['sku', 'packaging.weightGram', 'images.0', 'compatibility.0.note', 'stock.unitCostVnd', 'sale.endsAt'];
  expect(refused(undefined, paths)).toEqual(['sku', 'weightGram', 'picture', 'models', 'unitCostVnd', 'saleEndsAt']);
  expect([refused('SKU_TAKEN'), refused('FILE_SIZE'), refused('PART_CHANGED')]).toEqual([['sku'], ['picture'], []]);
  expect(refusedFieldsOf(new TypeError('fetch failed'))).toEqual({});
});
