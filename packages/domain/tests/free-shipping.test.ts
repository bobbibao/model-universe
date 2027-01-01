import { expect, it } from 'vitest';
import { freeShippingTierFor } from '../src/index.js';

it('offers the best code for an amount, and the first one below it', () => {
  const codes = [0, 499_999, 500_000, 1_999_999, 2_000_000].map((orderVnd) => freeShippingTierFor(orderVnd).code);
  expect(codes).toEqual(['FREESHIP30', 'FREESHIP30', 'FREESHIP30', 'FREESHIP30', 'FREESHIP50']);
});
