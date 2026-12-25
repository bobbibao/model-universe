import { describe, expect, it } from 'vitest';
import { addToBag, countOf, parseBag, setQuantity, takeOutOfBag } from '@/features/bag/utils/bag';
import { shownTotalVnd } from '@/features/checkout/utils/checkout';
import { isSlotPossible, meetingDays } from '@/features/checkout/utils/meeting';
import { idParam } from '@/lib/utils/search-params';

describe('the bag of a browser', () => {
  it('reads one that the shop kept before, without its names and prices', () => {
    const stored = [
      { productId: 4, quantity: 1, name: 'Old name', price: 5 },
      { productId: 9, quantity: 2 },
      { productId: 4, quantity: 2 },
    ];
    expect(parseBag(JSON.stringify(stored))).toEqual([
      { productId: 4, quantity: 3 },
      { productId: 9, quantity: 2 },
    ]);
  });

  it.each([null, '', 'no json', '{}', '[{"productId":0,"quantity":1},{"productId":3},null]'])(
    'starts empty with %s',
    (text) => {
      expect(parseBag(text)).toEqual([]);
    },
  );

  it('adds to a line, keeps the limit of the server and takes out what is set to nothing', () => {
    const bag = addToBag([{ productId: 1, quantity: 998 }], [{ productId: 1, quantity: 5 }]);
    expect(bag).toEqual([{ productId: 1, quantity: 999 }]);
    expect(countOf(addToBag(bag, [{ productId: 2, quantity: 3 }]))).toBe(1002);
    expect(setQuantity(bag, 1, 0)).toEqual([]);
  });

  it('gives an order what it took and keeps the rest', () => {
    const bag = [
      { productId: 1, quantity: 3 },
      { productId: 2, quantity: 1 },
      { productId: 3, quantity: 1 },
    ];
    const taken = [
      { productId: 1, quantity: 2 },
      { productId: 2, quantity: 1 },
      { productId: 9, quantity: 1 },
    ];
    expect(takeOutOfBag(bag, taken)).toEqual([
      { productId: 1, quantity: 1 },
      { productId: 3, quantity: 1 },
    ]);
  });
});

describe('what the customer confirms', () => {
  it('is the goods after their discount, with the fee after its own', () => {
    expect(shownTotalVnd({ totalVnd: 900_000, shippingDiscountVnd: 30_000 }, 37_000)).toBe(907_000);
  });
});

describe('a visit to the shop', () => {
  // 20:00 on 24 December in Vietnam.
  const now = Date.parse('2026-12-24T13:00:00Z');

  it('is on a day of the shop, whatever the clock of the device says', () => {
    expect(meetingDays(Date.parse('2026-12-24T18:00:00Z')).first).toBe('2026-12-25');
    expect(meetingDays(now)).toEqual({ first: '2026-12-24', last: '2027-02-22' });
  });

  it.each([
    ['2026-12-25', '18-21', false],
    ['2026-12-26', '09-12', true],
    ['2026-12-23', '09-12', false],
    ['2027-02-23', '09-12', false],
  ] as const)('on %s at %s is possible: %s', (day, slot, isPossible) => {
    expect(isSlotPossible(day, slot, 24, now)).toBe(isPossible);
  });
});

it.each([
  ['12', 12],
  [['7', '8'], 7],
  ['-1', null],
  ['1.5', null],
  ['x', null],
  [undefined, null],
] as const)('reads the id %j of an address as %j', (value, id) => {
  expect(idParam(value as string | string[] | undefined)).toBe(id);
});
