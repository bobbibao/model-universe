import { describe, expect, it } from 'vitest';
import { cartLine, mergeCartItems, subtotalVnd } from '#modules/sales/checkout/domain/cart/cart.js';

const product = { isSellable: true, stock: 5, salePriceVnd: 90_000 };
const two = { productId: 1, quantity: 2 };

it('has one line for each product and at most 999 of it', () => {
  const items = [two, { productId: 2, quantity: 600 }, { productId: 1, quantity: 1 }, { productId: 2, quantity: 600 }];
  expect(mergeCartItems(items)).toEqual([
    { productId: 1, quantity: 3 },
    { productId: 2, quantity: 999 },
  ]);
});

describe('a line', () => {
  it.each([
    ['OK', { stock: 2 }, 2, 180_000],
    ['INSUFFICIENT_STOCK', { stock: 1 }, 1, 0],
    ['OUT_OF_STOCK', { stock: 0 }, 0, 0],
    ['UNAVAILABLE', { isSellable: false }, 0, 0],
  ] as const)('is %s with %o', (status, facts, availableStock, lineTotalVnd) => {
    const line = cartLine(two, { ...product, ...facts });
    expect(line).toMatchObject({ status, availableStock, lineTotalVnd });
    expect(subtotalVnd([line, line])).toBe(lineTotalVnd * 2);
  });

  it('of an unknown product is unavailable', () => {
    expect(cartLine(two, null)).toMatchObject({ status: 'UNAVAILABLE', availableStock: 0, lineTotalVnd: 0 });
  });
});
