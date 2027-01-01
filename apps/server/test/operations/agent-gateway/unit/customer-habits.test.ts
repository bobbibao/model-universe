import { expect, it } from 'vitest';
import { habitsOf, type IPurchase } from '#modules/operations/agent-gateway/domain/assistant/customer-habits.policy.js';

const bought = (name: string, unitPriceVnd: number, day: string, more: Partial<IPurchase> = {}): IPurchase => ({
  name,
  unitPriceVnd,
  orderedAt: new Date(`${day}T05:00:00Z`),
  brandName: 'Bandai',
  itemType: 'new',
  quantity: 1,
  ...more,
});

it('one order is no habit, however much is in it', () => {
  expect(habitsOf([])).toBeNull();
  expect(habitsOf([bought('RG Nu', 900_000, '2026-12-01'), bought('MG Zaku', 1, '2026-12-01')])).toBeNull();
});

it('says what a customer buys most, for how much and how often', () => {
  expect(
    habitsOf([
      bought('RG Nu Gundam', 900_000, '2026-12-21', { quantity: 2 }),
      bought('HG Zaku II', 400_000, '2026-12-11'),
      bought('PG Unleashed', 6_000_000, '2026-12-11', { itemType: 'preowned' }),
      bought('MGEX Strike Freedom', 1_000_000, '2026-12-01', { brandName: 'Khác' }),
      bought('Kìm cắt HGstyle', 500_000, '2026-12-01'),
    ]),
  ).toEqual({
    lines: ['Bandai', 'Khác'],
    grades: ['RG', 'HG', 'PG', 'MGEX'],
    // Neither the dearest nor the cheapest.
    priceBand: { minVnd: 500_000, maxVnd: 1_000_000 },
    condition: 'both',
    daysBetweenOrders: 10,
    lastPurchaseAt: new Date('2026-12-21T05:00:00Z'),
  });
});
