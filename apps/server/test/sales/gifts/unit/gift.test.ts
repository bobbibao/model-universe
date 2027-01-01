import { expect, it } from 'vitest';
import { giftsFor, giftsOfProduct, type IGift, type IGiftGoods } from '#modules/sales/gifts/domain/gift.policy.js';

const gift = (values: Partial<IGift> = {}): IGift => ({
  ...{ id: 1, name: 'Móc khóa', imageUrl: null, stock: 10, givenCount: 0, minOrderVnd: 0 },
  ...{ productIds: [], itemTypes: [], modelKinds: [], brandNames: [], categoryIds: [] },
  ...{ isPerItem: false, isActive: true },
  ...values,
});
const goods = (id: number, facts: Partial<IGiftGoods> = {}): IGiftGoods => ({
  ...{ id, kind: 'model', itemType: 'new', modelKind: 'kit', brandName: 'Bandai', categoryId: 1 },
  ...facts,
});
const LINES = [
  { item: goods(5), quantity: 2, lineTotalVnd: 400_000 },
  { item: goods(6), quantity: 1, lineTotalVnd: 300_000 },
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
  expect(giftsOfProduct(gifts, goods(5)).map(({ id }) => id)).toEqual([1]);
});

const comesWith = (condition: Partial<IGift>, facts: Partial<IGiftGoods>): boolean =>
  giftsOfProduct([gift(condition)], goods(5, facts)).length > 0;

it.each([
  ['the condition of the model', { itemTypes: ['preowned'] }, { itemType: 'preowned' }, { itemType: 'new' }],
  ['what the model is', { modelKinds: ['metal_build'] }, { modelKind: 'metal_build' }, { modelKind: null }],
  ['the brand, however it is written', { brandNames: ['bandai '] }, { brandName: 'Bandai' }, { brandName: 'MC' }],
  ['the category', { categoryIds: [3, 4] }, { categoryId: 4 }, { categoryId: null }],
] as const)('comes with a group of models: %s', (_, condition, inGroup, outside) => {
  expect(comesWith(condition, inGroup)).toBe(true);
  expect(comesWith(condition, outside)).toBe(false);
  expect(comesWith(condition, { ...inGroup, kind: 'part' })).toBe(false);
});

it('needs one of each kind of group, and comes with a product that was named beside them', () => {
  const secondHandBandai = { itemTypes: ['preowned'], brandNames: ['Bandai', 'MC'] } as const;
  expect(comesWith(secondHandBandai, { itemType: 'preowned', brandName: 'MC' })).toBe(true);
  expect(comesWith(secondHandBandai, { itemType: 'new', brandName: 'MC' })).toBe(false);
  expect(comesWith({ ...secondHandBandai, productIds: [5] }, { itemType: 'new', kind: 'part' })).toBe(true);
});
