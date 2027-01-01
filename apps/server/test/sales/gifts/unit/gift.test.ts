import { expect, it } from 'vitest';
import { giftsFor, giftsOfProduct, type IGift } from '#modules/sales/gifts/domain/gift.policy.js';

const gift = (values: Partial<IGift> = {}): IGift => ({
  ...{ id: 1, name: 'Móc khóa', imageUrl: null, stock: 10, givenCount: 0, minOrderVnd: 0 },
  ...{ productIds: [], isPerItem: false, isActive: true },
  ...values,
});
const LINES = [
  { productId: 5, quantity: 2, lineTotalVnd: 400_000 },
  { productId: 6, quantity: 1, lineTotalVnd: 300_000 },
];
const quantities = (...gifts: IGift[]) => giftsFor(gifts, LINES).map(({ giftId, quantity }) => [giftId, quantity]);

it('comes once with every order, several gifts together', () => {
  expect(quantities(gift(), gift({ id: 2 }))).toEqual([
    [1, 1],
    [2, 1],
  ]);
  expect(giftsFor([gift()], [])).toEqual([]);
});

it('comes from its amount on, counted over the whole order', () => {
  expect(quantities(gift({ minOrderVnd: 700_000 }))).toEqual([[1, 1]]);
  expect(quantities(gift({ minOrderVnd: 700_001 }))).toEqual([]);
});

it('comes with its products only, once or for each unit', () => {
  expect(quantities(gift({ productIds: [5, 9] }))).toEqual([[1, 1]]);
  expect(quantities(gift({ productIds: [5, 9], isPerItem: true }))).toEqual([[1, 2]]);
  expect(quantities(gift({ isPerItem: true }))).toEqual([[1, 3]]);
  expect(quantities(gift({ productIds: [9] }))).toEqual([]);
});

it('gives no more than there is, and nothing while it is off', () => {
  expect(quantities(gift({ isPerItem: true, stock: 2 }))).toEqual([[1, 2]]);
  expect(quantities(gift({ stock: 0 }), gift({ isActive: false }))).toEqual([]);
});

it('tells on a product also the gift that needs a larger order', () => {
  const gifts = [gift({ minOrderVnd: 9_000_000 }), gift({ id: 2, productIds: [6] }), gift({ id: 3, stock: 0 })];
  expect(giftsOfProduct(gifts, 5).map(({ id }) => id)).toEqual([1]);
});
