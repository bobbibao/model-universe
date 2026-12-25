import { describe, expect, it } from 'vitest';
import { priceErrors } from '#modules/growth/market/policies/market.policy.js';

const NOW = new Date('2026-10-25T05:00:00Z');
const price = {
  competitor: { website: 'https://www.hobby.example' },
  sku: 'MU-1',
  isKnownSku: true,
  url: 'https://hobby.example/kits/1',
  observedAt: NOW,
  isWatched: true,
};
const wrong = (columns: Partial<typeof price> | object) =>
  priceErrors({ ...price, ...columns }, NOW).map(({ path }) => path);

describe('a price somebody saw', () => {
  it('can be saved with our product or the page it was on', () => {
    expect(wrong({})).toEqual([]);
    expect(wrong({ url: null, isWatched: false })).toEqual([]);
    expect(wrong({ sku: null, isKnownSku: false })).toEqual([]);
  });

  it.each([
    ['of nobody we know', { competitor: null }, 'competitor'],
    ['of a product we do not have', { isKnownSku: false }, 'sku'],
    ['with neither product nor page', { sku: null, url: null, isWatched: false }, 'sku'],
    ['of the day after tomorrow', { observedAt: new Date('2026-10-26T05:00:01Z') }, 'observedAt'],
  ])('is refused %s', (_, columns, path) => {
    expect(wrong(columns)).toEqual([path]);
  });

  it.each([
    ['a marketplace', { url: 'https://shopee.example/1' }],
    ['a page nobody named', { url: null }],
    ['a competitor without a website', { competitor: { website: null } }],
    ['another host of the same name', { url: 'https://hobby.example.evil.example/1' }],
  ])('is not watched on %s', (_, columns) => {
    expect(wrong(columns)).toEqual(['isWatched']);
  });
});
