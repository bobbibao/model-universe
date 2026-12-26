import { expect, it } from 'vitest';
import { productIdOf } from '#modules/operations/notifications/domain/alerts/alert.policy.js';

it.each([
  ['catalog_issue:42', 42],
  ['catalog_issue:abc', null],
  ['new_order:42', null],
])('reads the product of the alert %s', (dedupeKey, productId) => {
  expect(productIdOf({ dedupeKey })).toBe(productId);
});
