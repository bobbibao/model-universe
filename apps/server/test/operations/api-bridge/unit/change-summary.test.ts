import { expect, it } from 'vitest';
import { askedFacts, knownFacts } from '#modules/operations/api-bridge/policies/change-summary.policy.js';

it('says money in dong, and what a selling price makes of the list price', () => {
  expect(askedFacts({ orderId: 12, amountVnd: 1_250_000, sellingPriceVnd: 900_000 })).toEqual([
    { label: 'Đơn hàng', value: '12' },
    { label: 'Số tiền', value: '1.250.000 ₫' },
    { label: 'Giá bán S', value: '900.000 ₫' },
    { label: 'Giá niêm yết', value: '1.000.000 ₫' },
  ]);
});

it('leaves nothing out that was asked, except what is for the machine', () => {
  const asked = {
    ...{ expectedVersion: 3, requestKey: 'abc', isApproved: false, somethingNew: 'x', reason: null },
    items: Array.from({ length: 52 }, (_, index) => ({ productId: index + 1, quantity: 2 })),
  };
  expect(askedFacts(asked)).toEqual([
    { label: 'Duyệt', value: 'không' },
    { label: 'somethingNew', value: 'x' },
    {
      label: 'Sản phẩm',
      value: `${Array.from({ length: 50 }, (_, index) => `Sản phẩm: ${index + 1}, Số lượng: 2`).join('; ')}; và 2 mục nữa`,
    },
  ]);
});

it('names a setting of the agent, and leaves out what only holds other fields', () => {
  const change = { key: 'growth.goal', value: { revenue_target_vnd: 'auto', margin_floor_pct: 15 } };
  expect(askedFacts({ change })).toEqual([
    { label: 'Mục', value: 'Mục tiêu tháng' },
    { label: 'Mục tiêu doanh thu', value: 'tự động' },
    { label: 'Lãi tối thiểu (%)', value: '15' },
  ]);
});

it('shows of how things are only what has a word', () => {
  const state = {
    id: 4,
    status: 'PENDING',
    totalVnd: 500_000,
    checksum: 'f00',
    payment: { status: 'PAID' },
    items: [1],
  };
  expect(knownFacts(state)).toEqual([
    { label: 'Trạng thái', value: 'PENDING' },
    { label: 'Tổng tiền', value: '500.000 ₫' },
  ]);
  expect(knownFacts(null)).toEqual([]);
  expect(knownFacts([state])).toEqual([]);
});
