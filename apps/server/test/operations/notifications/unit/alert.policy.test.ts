import { describe, expect, it } from 'vitest';
import { productIdOfAlert } from '#modules/operations/notifications/policies/alert.policy.js';

describe('productIdOfAlert', () => {
  it('extracts the product id from catalog_issue alerts', () => {
    expect(productIdOfAlert('catalog_issue', 'catalog_issue:42')).toBe(42);
  });

  it('returns null for other alert kinds or non-numeric keys', () => {
    expect(productIdOfAlert('order_placed', 'catalog_issue:42')).toBeNull();
    expect(productIdOfAlert('catalog_issue', 'catalog_issue:abc')).toBeNull();
    expect(productIdOfAlert('catalog_issue', 'product:42')).toBeNull();
  });
});
