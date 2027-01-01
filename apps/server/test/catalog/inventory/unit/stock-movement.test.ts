import { describe, expect, it } from 'vitest';
import { lotsForSale } from '#modules/catalog/inventory/domain/stock-lot.js';
import { mergeStockItems } from '#modules/catalog/inventory/domain/stock-movement.js';

it('keeps FIFO on tied costs, placing unknown costs last only under HIFO', () => {
  const lots = [null, 20, 30, 20].map((unitCostVnd, lotId) => ({
    lotId,
    unitCostVnd,
    quantity: 1,
    receivedAt: new Date(lotId),
  }));
  expect(lotsForSale(lots, 'HIFO').map(({ lotId }) => lotId)).toEqual([2, 1, 3, 0]);
  expect(lotsForSale(lots, 'FIFO').map(({ lotId }) => lotId)).toEqual([0, 1, 2, 3]);
});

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
