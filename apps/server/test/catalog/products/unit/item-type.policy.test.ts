import { expect, it } from 'vitest';
import { itemTypeOf } from '#modules/catalog/products/domain/products/item-type.policy.js';

it.each(['preowned', 'incomplete', 'defective'])('reads an older %s product as 2hand', (condition) => {
  expect(itemTypeOf({ condition, modelFamilyId: null, itemTypeKey: 'new' })).toBe('preowned');
});

it('uses the reviewed type once the product has a model family', () => {
  expect(itemTypeOf({ condition: 'new', modelFamilyId: 1, itemTypeKey: 'preowned' })).toBe('preowned');
  expect(itemTypeOf({ condition: 'new', modelFamilyId: null, itemTypeKey: 'preowned' })).toBe('new');
});
