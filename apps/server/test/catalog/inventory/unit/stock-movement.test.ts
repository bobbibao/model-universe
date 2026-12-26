import { describe, expect, it } from 'vitest';
import { mergeStockItems } from '#modules/catalog/inventory/domain/stock/stock-movement.js';

describe('the items of one stock change', () => {
  it('are one per product, in the order of their ids', () => {
    const items = [
      { productId: 7, quantity: 1 },
      { productId: 3, quantity: 2 },
      { productId: 7, quantity: 2 },
    ];
    expect(mergeStockItems(items)).toEqual([
      { productId: 3, quantity: 2 },
      { productId: 7, quantity: 3 },
    ]);
  });

  it.each([0, -1, 1.5, Number.NaN])('never move %s units', (quantity) => {
    expect(() => mergeStockItems([{ productId: 1, quantity }])).toThrow('whole quantity');
  });
});
