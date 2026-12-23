import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { discountedPriceVnd, isSafeSalePercent, listPriceVnd, memberPriceVnd } from '../src/index.js';
import { vnd } from './arbitraries.js';

describe('list and member price', () => {
  it('gives back exactly the selling price', async () => {
    expect(listPriceVnd(1_050_000)).toBe(1_166_667);
    expect(memberPriceVnd(1_166_667)).toBe(1_050_000);
    await fc.assert(fc.property(vnd, (sellingVnd) => memberPriceVnd(listPriceVnd(sellingVnd)) === sellingVnd));
  });

  it('takes a percentage off in whole VND', () => {
    expect(discountedPriceVnd(1_155_000, 10)).toBe(1_039_500);
    expect(discountedPriceVnd(333, 15)).toBe(283);
  });
});

describe('sale percentage', () => {
  it('keeps 80% of the standard profit', () => {
    // R 1,222,222, C 900,000: the standard profit is 200,000, so a sale must leave 160,000.
    expect(isSafeSalePercent(1_222_222, 900_000, 12)).toBe(true);
    expect(isSafeSalePercent(1_222_222, 900_000, 16)).toBe(false);
  });

  it('is refused without a known cost, without a profit and outside 1 to 25 whole percent', () => {
    expect(isSafeSalePercent(1_000_000, 0, 10)).toBe(false);
    expect(isSafeSalePercent(1_000_000, 950_000, 1)).toBe(false);
    for (const percent of [0, 12.5, 26]) expect(isSafeSalePercent(1_000_000, 100_000, percent)).toBe(false);
  });
});
