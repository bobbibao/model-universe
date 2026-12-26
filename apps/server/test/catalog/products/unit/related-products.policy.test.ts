import { expect, it } from 'vitest';
import {
  type IComparedProduct,
  oneOfEachModel,
  rankRelated,
} from '#modules/catalog/products/domain/search/related-products.policy.js';

const product = (id: number, changes: Partial<IComparedProduct> = {}): IComparedProduct => ({
  id,
  name: 'Astral knight',
  brandName: 'Bandai',
  scale: '1/100',
  modelCode: `CODE-${id}`,
  categoryId: 1,
  modelFamilyId: null,
  itemType: 'new',
  assemblyState: 'unassembled',
  salePriceVnd: 1_000_000,
  stock: 2,
  sold: 0,
  ...changes,
});
const idsOf = (candidates: readonly IComparedProduct[], limit?: number) =>
  rankRelated(product(1), candidates, limit).map((related) => related.product.id);

it('leaves out the product itself, what is sold out and a second one of a model', () => {
  expect(
    idsOf([
      product(1),
      product(2),
      product(3, { stock: 0 }),
      product(4, { modelCode: 'CODE-1' }),
      product(5, { modelCode: 'code-2' }),
    ]),
  ).toEqual([2]);
});

it('prefers what is alike over what sells well or is cheap', () => {
  const other = { name: 'Unrelated', brandName: 'Other', categoryId: null, scale: '1/60', sold: 999_999 };
  const [first, second] = rankRelated(product(1), [product(2, { ...other, salePriceVnd: 100_000 }), product(3)]);
  expect(first).toMatchObject({ product: { id: 3 }, reason: 'category' });
  expect(second).toMatchObject({ product: { id: 2 }, reason: 'discover' });
});

it('prefers a price nearby, and then always the same order', () => {
  expect(idsOf([product(2, { salePriceVnd: 9_000_000 }), product(3, { salePriceVnd: 1_100_000 })])).toEqual([3, 2]);
  expect(idsOf([product(8), product(3), product(5)])).toEqual([3, 5, 8]);
});

it('invents no likeness where nothing is known', () => {
  const unknown = { name: '', brandName: '', categoryId: null, scale: null, salePriceVnd: 0 };
  expect(rankRelated(product(1, unknown), [product(2, unknown)])).toMatchObject([{ reason: 'discover' }]);
});

it('shows 4, and never more than 8', () => {
  const candidates = Array.from({ length: 12 }, (_, index) => product(index + 2));
  expect(idsOf(candidates)).toHaveLength(4);
  expect(idsOf(candidates, 100)).toHaveLength(8);
});

it('takes of another model the condition closest to this one, and none of its own model', () => {
  const source = product(1, { modelFamilyId: 7 });
  const chosen = oneOfEachModel(source, [
    product(2, { modelFamilyId: 7 }),
    product(3, { modelFamilyId: 8, itemType: 'preowned' }),
    product(4, { modelFamilyId: 8, salePriceVnd: 5_000_000 }),
    product(5, { modelFamilyId: 8, salePriceVnd: 2_000_000 }),
    product(6),
  ]);
  expect(chosen.map(({ id }) => id)).toEqual([5, 6]);
});
