import { expect, it } from 'vitest';
import { correctedStock } from '#modules/catalog/inventory/domain/stock/stock-adjustment.policy.js';

const product = { sku: 'RX-78-2', partnerId: null, stock: 5 };

it('sets what was counted or adds the change', () => {
  expect(correctedStock(product, 5, { mode: 'set', value: 3 })).toBe(3);
  expect(correctedStock(product, 5, { mode: 'add', value: -5 })).toBe(0);
  expect(correctedStock(product, 5, { mode: 'add', value: 99_995 })).toBe(100_000);
});

it.each([
  ['STOCK_PARTNER_OWNED', { ...product, partnerId: 4 }, 5, 1],
  ['STOCK_CHANGED', product, 4, 1],
  ['STOCK_RANGE', product, 5, -6],
  ['STOCK_RANGE', product, 5, 99_996],
])('refuses with %s', (reason, adjusted, expectedStock, value) => {
  expect(() => correctedStock(adjusted, expectedStock, { mode: 'add', value })).toThrow(
    expect.objectContaining({ reason }) as Error,
  );
});
