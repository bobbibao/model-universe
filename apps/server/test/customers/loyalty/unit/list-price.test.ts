import { expect, it } from 'vitest';
import { isTrustedListPrice } from '#modules/customers/loyalty/domain/coupons/list-price.policy.js';

const published = { listPriceVnd: 900_000, sellingPriceVnd: null, isListPriceVerified: true, approvedPriceVnd: null };

it.each([
  ['the published price', published, true, false],
  [
    'a price that follows the selling price',
    { ...published, sellingPriceVnd: 810_000, isListPriceVerified: false },
    true,
    true,
  ],
  ['no real list price', { ...published, isListPriceVerified: false, approvedPriceVnd: 900_000 }, false, false],
  ['the approved price', { ...published, approvedPriceVnd: 900_000 }, true, true],
  ['a price changed after its approval', { ...published, approvedPriceVnd: 950_000 }, false, false],
])('%s: recorded %o', (_name, evidence, isTrusted, isTrustedWhenRequired) => {
  expect(isTrustedListPrice(evidence, 'recorded')).toBe(isTrusted);
  expect(isTrustedListPrice(evidence, 'required')).toBe(isTrustedWhenRequired);
});
