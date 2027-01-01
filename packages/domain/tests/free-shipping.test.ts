import { expect, it } from 'vitest';
import { DEFAULT_FREE_SHIPPING, freeShippingFor, nextFreeShipping } from '../src/index.js';

const SALE = { code: 'TET30', minOrderVnd: 1_000_000, maxShippingVnd: 30_000 };
const SMALL = { code: 'SMALL5', minOrderVnd: 2_000_000, maxShippingVnd: 5_000 };
const TIERS = [SALE, SMALL, DEFAULT_FREE_SHIPPING];

it('pays at most 10,000 VND from 500,000 VND on unless an admin says otherwise', () => {
  expect(DEFAULT_FREE_SHIPPING).toEqual({ code: 'FREESHIP10', minOrderVnd: 500_000, maxShippingVnd: 10_000 });
});

it('offers the code that pays the most for an amount, and the closest one below all of them', () => {
  const codes = [0, 499_999, 500_000, 999_999, 1_000_000, 3_000_000].map(
    (orderVnd) => freeShippingFor(TIERS, orderVnd)?.code,
  );
  expect(codes).toEqual(['FREESHIP10', 'FREESHIP10', 'FREESHIP10', 'FREESHIP10', 'TET30', 'TET30']);
  expect(freeShippingFor([], 500_000)).toBeUndefined();
});

it('leads only to a code that pays more', () => {
  const next = [0, 500_000, 1_000_000].map((orderVnd) => nextFreeShipping(TIERS, orderVnd)?.code);
  expect(next).toEqual(['FREESHIP10', 'TET30', undefined]);
});
