import { describe, expect, it } from 'vitest';
import { periodOf } from '#common/domain/period.js';
import {
  type IReportedLine,
  type IReportedOrder,
  type IReportFacts,
  summarize,
} from '#modules/operations/reporting/reports/business-report.js';

const line = (columns: Partial<IReportedLine> = {}): IReportedLine => ({
  id: 1,
  productId: 1,
  productName: 'RX-78-2',
  quantity: 1,
  unitPriceVnd: 1_000_000,
  listPriceVnd: 1_100_000,
  stockCostVnd: null,
  partnerId: null,
  ...columns,
});
const NOON = new Date('2026-10-25T12:00:00+07:00');
const order = (columns: Partial<IReportedOrder> = {}): IReportedOrder => ({
  id: 1,
  status: 'DELIVERED',
  createdAt: NOON,
  deliveredAt: NOON,
  subtotalVnd: 1_000_000,
  discountVnd: 0,
  shippingFeeVnd: 0,
  shippingDiscountVnd: 0,
  taxVnd: 0,
  totalVnd: 1_000_000,
  couponCode: null,
  voucherVnd: 0,
  rankVnd: 0,
  isFundedByShop: false,
  lines: [line()],
  review: { isComplete: true, unitCostsVnd: new Map([[1, 600_000]]) },
  ...columns,
});
const NOTHING: IReportFacts = { orders: [], refunds: [], cash: [], restocks: [], expenses: [] };
const october = periodOf({ from: '2026-10-01', to: '2026-10-31' });
const inOctober = (facts: Partial<IReportFacts>) => summarize({ ...NOTHING, ...facts }, october);

describe('the business report', () => {
  it('knows the profit once every cost is known', () => {
    const paid = { category: 'PACKAGING', amountVnd: 50_000, incurredAt: NOON } as const;
    expect(inOctober({ orders: [order()], expenses: [paid] })).toMatchObject({
      netRevenueVnd: 1_000_000,
      cogsVnd: 600_000,
      expenseVnd: 50_000,
      profitVnd: 350_000,
      marginPercent: 35,
    });
  });

  it('takes the cost from the stock, unless an admin entered another one', () => {
    const lines = [line({ id: 1, quantity: 2, stockCostVnd: 1_700_000 }), line({ id: 2, stockCostVnd: 500_000 })];
    const review = { isComplete: true, unitCostsVnd: new Map([[2, 450_000]]) };
    const amounts = { subtotalVnd: 3_000_000, totalVnd: 3_000_000 };
    expect(inOctober({ orders: [order({ ...amounts, lines, review })] })).toMatchObject({
      cogsVnd: 2_150_000,
      profitVnd: 850_000,
    });
    // The other costs of the order still need somebody to look at them.
    expect(inOctober({ orders: [order({ ...amounts, lines, review: null })] })).toMatchObject({
      cogsVnd: 2_200_000,
      profitVnd: null,
      quality: { missingCostUnits: 0, unreviewedOrders: 1 },
    });
  });

  it.each<[string, Partial<IReportedOrder>]>([
    ['nobody reviewed', { review: null }],
    ['with a cost missing', { review: { isComplete: true, unitCostsVnd: new Map() } }],
    ['with goods of a partner', { lines: [line({ partnerId: 4 })] }],
    ['whose amounts do not add up', { totalVnd: 999_999 }],
    ['without a day of delivery', { deliveredAt: null }],
  ])('says the profit is unknown with an order %s', (_, columns) => {
    expect(inOctober({ orders: [order(columns)] }).profitVnd).toBeNull();
  });

  it('knows that a quiet month made no profit', () => {
    expect(inOctober({}).profitVnd).toBe(0);
  });

  it('counts an order on the day of delivery in Vietnam', () => {
    const lateInUtc = order({ deliveredAt: new Date('2026-10-31T17:00:00Z') });
    expect(inOctober({ orders: [lateInUtc] }).orders).toBe(0);
    expect(inOctober({ orders: [order({ deliveredAt: new Date('2026-10-31T16:59:59Z') })] }).orders).toBe(1);
  });

  it('orders equal products by id', () => {
    const lines = [7, 3, 5].map((productId) => line({ id: productId, productId }));
    const { topProducts } = inOctober({ orders: [order({ lines })] });
    expect(topProducts.map(({ productId }) => productId)).toEqual([3, 5, 7]);
  });
});
