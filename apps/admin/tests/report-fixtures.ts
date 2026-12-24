import type { CostType } from '../src/features/finance/cost';
import type { BookedOrder, Expense } from '../src/features/finance/finance-query';
import type { BusinessReport, PeriodSummary } from '../src/features/reports/report';

const AT = '2026-12-10T03:00:00.000Z';

export const summaryOf = (values: Partial<PeriodSummary> = {}): PeriodSummary => ({
  ...{ orders: 4, soldUnits: 6, soldMerchandiseVnd: 4_500_000, grossMerchandiseVnd: 5_000_000, markdownVnd: 500_000 },
  ...{ orderDiscountVnd: 400_000, merchandiseRefundVnd: 800_000, shippingSupportVnd: 37_000, netShippingVnd: 0 },
  ...{ netMerchandiseVnd: 3_300_000, netRevenueVnd: 3_300_000, verifiedCashNetVnd: 3_600_000 },
  ...{ cogsVnd: null, knownCogsVnd: 400_000, expenseVnd: 300_000, profitVnd: null, marginPercent: null },
  ...{ aovVnd: 1_025_000, cancelledOrders: 2, refundedOrders: 1 },
  quality: {
    ...{ missingCostUnits: 3, missingRestockUnits: 0, missingListUnits: 0, unreviewedOrders: 2, partnerUnits: 0 },
    ...{ mismatchOrders: 0, missingDeliveryDates: 0 },
  },
  promotions: {
    ...{ memberVnd: 400_000, voucherVnd: 0, rankVnd: 0, unclassifiedVnd: 0, confirmedShopFundedVnd: 437_000 },
    ...{ shippingSupportVnd: 37_000, totalVnd: 937_000 },
  },
  expenseGroups: [
    { category: 'PACKAGING', amountVnd: 350_000 },
    { category: 'OTHER', amountVnd: -50_000 },
  ],
  topProducts: [{ productId: 3, name: 'HG Aerial', quantity: 2, merchandiseVnd: 900_000 }],
  topProductsByRevenue: [{ productId: 6, name: 'RG Hi-Nu', quantity: 1, merchandiseVnd: 1_100_000 }],
  ...values,
});

export const reportOf = (values: Partial<BusinessReport> = {}): BusinessReport => ({
  ...{ from: '2026-12-01', to: '2026-12-24', previousFrom: '2026-11-07', previousTo: '2026-11-30' },
  ...{ granularity: 'day', current: summaryOf(), previous: summaryOf({ netRevenueVnd: 3_000_000, expenseVnd: 0 }) },
  series: [{ date: '2026-12-10', netRevenueVnd: 3_300_000, verifiedCashNetVnd: 0, expenseVnd: 0, profitVnd: null }],
  stock: {
    ...{ asOf: AT, units: 69, referenceValueVnd: 88_000_000, uncostedUnits: 3, undatedUnits: 5 },
    aging: [{ id: 9, name: 'MG Cũ', stock: 4, lastReceivedAt: '2026-06-01T03:00:00.000Z' }],
  },
  ...values,
});

export const costType = (values: Partial<CostType> = {}): CostType => ({
  ...{ id: 1, name: 'Thùng carton', category: 'PACKAGING', basis: 'QUANTITY', unit: 'thùng', unitCostVnd: 8_000 },
  ...{ isActive: true, version: 3, createdAt: AT, updatedAt: AT },
  ...values,
});

export const expenseOf = (values: Partial<Expense> = {}): Expense => ({
  ...{ id: 11, name: 'Thùng carton', category: 'PACKAGING', basis: 'QUANTITY', unit: 'thùng', quantity: 2.5 },
  ...{ unitCostVnd: 8_000, amountVnd: 20_000, orderId: 5, incurredOn: '2026-12-10', note: 'Phiếu mua 01' },
  ...{ reversesId: null, isReversed: false, createdAt: AT, recordedByUserId: 7 },
  ...{ costTypeId: 1, typeVersion: 3 },
  ...values,
});

export const bookedOrder = (values: Partial<BookedOrder> = {}): BookedOrder => ({
  ...{ id: 5, status: 'DELIVERED', salesChannel: 'WEBSITE', recipientName: 'An Nguyễn', subtotalVnd: 2_000_000 },
  ...{ discountVnd: 200_000, shippingFeeVnd: 0, shippingDiscountVnd: 0, taxVnd: 0, totalVnd: 1_800_000 },
  items: [{ id: 51, productId: 3, partnerId: null, productName: 'HG Aerial', quantity: 2, unitPriceVnd: 1_000_000 }],
  ...{ createdAt: AT, deliveredAt: AT, review: null },
  ...values,
});
