import { expect, it } from 'vitest';
import {
  assertPlace,
  type ICategoryPlace,
  pathOf,
  shownCategories,
  withBelow,
} from '#modules/catalog/parts/policies/category-tree.policy.js';
import { partSku } from '#modules/catalog/parts/policies/part-sku.policy.js';

const place = (id: number, parentId: number | null, isActive = true): ICategoryPlace => ({ id, parentId, isActive });
/** 1 > 2 > 3, and 4 beside them. */
const TREE = [place(1, null), place(2, 1), place(3, 2), place(4, null)];
const idsOf = (categories: readonly ICategoryPlace[]) => categories.map(({ id }) => id);

it('finds what is above and below a category', () => {
  expect([...withBelow(TREE, [1])]).toEqual([1, 2, 3]);
  expect([...withBelow(TREE, [3, 4])]).toEqual([3, 4]);
  expect(idsOf(pathOf(TREE, 3))).toEqual([1, 2, 3]);
  expect(pathOf(TREE, 9)).toEqual([]);
});

it('hides what is below a hidden category', () => {
  expect(idsOf(shownCategories([place(1, null, false), place(2, 1), place(3, 2), place(4, null)]))).toEqual([4]);
});

it('never puts a category below itself', () => {
  const code = 'VK';
  expect(() => {
    assertPlace(TREE, 1, { parentId: 3, code });
  }).toThrow(expect.objectContaining({ reason: 'CATEGORY_LOOP' }));
  expect(() => {
    assertPlace(TREE, 2, { parentId: 2, code });
  }).toThrow();
  expect(() => {
    assertPlace(TREE, 2, { parentId: 4, code });
    assertPlace(TREE, null, { parentId: 3, code });
    assertPlace(TREE, 2, { parentId: null, code });
  }).not.toThrow();
});

it('asks for a short code at the top, because it is in the SKU, and for a parent there is', () => {
  for (const wrong of [
    { parentId: null, code: 'VK-KIEM' },
    { parentId: null, code: 'TOOLONG' },
    { parentId: 9, code: 'VK' },
  ])
    expect(() => {
      assertPlace(TREE, null, wrong);
    }).toThrow();
  expect(partSku('VK', 1)).toBe('UM-DL-VK-0001');
  expect(partSku('KN', 12_345)).toBe('UM-DL-KN-12345');
});
