import { describe, expect, it } from 'vitest';
import { oneOfEach, spokenOf } from '#modules/catalog/parts/policies/shop-models.policy.js';

describe('the models of the shop', () => {
  it('are one line for the new and the second-hand ones, the new one first', () => {
    const product = { brandName: 'Motor Nuclear', modelCode: null, modelFamilyId: null, isNew: true };
    const products = [
      { ...product, id: 1, modelFamilyId: 7, isNew: false },
      { ...product, id: 2, modelFamilyId: 7 },
      { ...product, id: 3, modelCode: 'MNP-XH05', isNew: false },
      { ...product, id: 4, modelCode: 'mnp-xh05', isNew: false },
      { ...product, id: 5 },
      { ...product, id: 6 },
    ];
    expect(oneOfEach(products).map(({ id }) => id)).toEqual([2, 3, 5, 6]);
  });
});

describe('what the name of a part speaks of', () => {
  const models = [
    { id: 1, names: ['motor nuclear lu bu', 'mnp-xh05', 'lu bo'] },
    { id: 2, names: ['mg destiny gundam', 'mg-destiny'] },
    { id: 3, names: ['hg gundam aerial', 'hg-aerial'] },
    { id: 4, names: ['ma chao', 'ma sieu'] },
  ];
  const found = (partName: string) => spokenOf(models, partName).map(({ id }) => id);

  it.each([
    ['ao choang lu bo', [1]],
    ['ao choang vai do lu bo ban dep', [1]],
    ['kiem destiny', [2]],
    ['tay trai gundam destiny', [2]],
    ['chan mnp-xh05', [1]],
  ])('%s', (partName, ids) => {
    expect(found(partName)).toEqual(ids);
  });

  it('is nothing for words that many models have, or that are no name', () => {
    expect(found('kiem gundam')).toEqual([]);
    expect(found('ma den')).toEqual([]);
    expect(found('')).toEqual([]);
  });
});
