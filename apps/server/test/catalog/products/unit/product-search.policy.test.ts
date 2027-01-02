import { describe, expect, it } from 'vitest';
import {
  otherNamesOf,
  searchTermsOf,
  understandSearch,
} from '#modules/catalog/products/domain/search/search-query.policy.js';
import { rankBySearch } from '#modules/catalog/products/domain/search/search-ranking.policy.js';
import { compactText, withoutAccents, wordsOf } from '#modules/catalog/products/domain/search/search-text.js';

it('reads Vietnamese text without accents, case or spaces', () => {
  expect(withoutAccents('Điển Vi, Lữ Bố')).toBe('Dien Vi, Lu Bo');
  expect(['Ngao Bính', 'ngaobinh', 'NGAO-BINH'].map(compactText)).toEqual(['ngaobinh', 'ngaobinh', 'ngaobinh']);
  expect(wordsOf('  Na Tra / (mô hình) MNP-XH04, 1/100 ')).toEqual(['na', 'tra', 'mo', 'hinh', 'mnp', 'xh04', '1/100']);
});

describe('understanding a search', () => {
  it.each([
    [
      'ao-bing',
      'MNP-XH03',
      ['Ao Binh', 'aobing', 'ngao bính', 'Ngao Binh', 'aobing figure', 'figure aobing', 'mnp xh03'],
    ],
    ['ne-zha', 'MNP-XH04', ['Natra', 'na tra', 'Nezha', 'na tra mô hình', 'mô hình natra']],
  ])('knows %s under every name', (id, code, texts) => {
    for (const text of texts) {
      const { characters, modelCodes } = understandSearch(text);
      expect(characters.map((character) => character.id)).toEqual([id]);
      expect(modelCodes).toContain(code);
    }
  });

  it('knows what else people call a product, by its name or its code', () => {
    expect(otherNamesOf('Motor Nuclear Lu Bu', null)).toContain('Lữ Bố');
    expect(otherNamesOf('Motor Nuclear', 'MNP-XH04')).toContain('Na Tra');
    expect(otherNamesOf('MG Destiny', 'MG-DESTINY')).toEqual([]);
  });

  it('looks for every word of an unknown name, with and without accents', () => {
    expect(searchTermsOf('Doanh Chính 50%')).toEqual({
      modelCodes: [],
      names: [],
      words: [['Doanh'], ['Chính', 'Chinh'], ['50']],
    });
  });

  it('takes the words for a kind as the search when there is nothing else', () => {
    expect(understandSearch('mô hình')).toMatchObject({ coreWords: ['mo', 'hinh'], descriptors: [] });
  });
});

describe('the order of the results', () => {
  const product = (id: number, modelCode: string, name: string, assemblyState = 'unassembled') => ({
    ...{ id, modelCode, name, assemblyState },
    sku: `${modelCode}-01`,
    brandName: id === 5 ? 'Bandai' : 'Motor Nuclear',
    stock: 3,
    sold: 10,
  });
  const products = [
    product(1, 'MNP-XH03', 'MNP-XH03 - Ao Bing / Ngao Bính (màu gốc)'),
    product(2, 'MNQ-XH03', 'MNQ-XH03 - Ao Bing / Ngao Bính (Metal Build Figure)', 'assembled'),
    product(3, 'MNP-XH04', 'MNP-XH04 - Ne Zha / Na Tra (màu gốc)'),
    product(4, 'MNP-XH01', 'MNP-XH01 - Bai Qi / Bạch Khởi (màu gốc)'),
    product(5, 'GN-002', 'Mô hình lắp ráp Gundam Dynames'),
  ];

  it.each([
    ['aobing', [1, 2]],
    ['aobing figure', [2, 1]],
    ['Natra', [3]],
    ['na tra mô hình', [3]],
    ['mô hình natra', [3]],
    ['Gundam Dynames', [5]],
    ['mnp-xh01', [4]],
    ['không có gì như vậy', []],
  ])('of "%s" is %j', (text, ids) => {
    expect(rankBySearch(products, text).map(({ id }) => id)).toEqual(ids);
  });

  it('prefers what is in stock, then what sells, then the older product', () => {
    const same = { ...products[4]! };
    const ranked = rankBySearch(
      [
        { ...same, id: 9 },
        { ...same, id: 8 },
        { ...same, id: 7, stock: 0 },
        { ...same, id: 6, sold: 50 },
      ],
      'Dynames',
    );
    expect(ranked.map(({ id }) => id)).toEqual([6, 8, 9, 7]);
  });
});
