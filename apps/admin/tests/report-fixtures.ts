import type { CostType } from '../src/features/finance/utils/cost';
import type { BookedOrder, Expense } from '../src/features/finance/utils/finance-query';
import type { BusinessReport, PeriodSummary } from '../src/features/reports/utils/report';
import type {
  Customer,
  CustomerStatistics,
  PlacedOrders,
  ProductStatistics,
  RankedProduct,
} from '../src/features/reports/utils/statistics';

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
  ...{ costTypeId: 1, typeVersion: 3, group: 'OPERATING', buybackRequestId: null },
  ...{ paymentMethod: null, documentCode: null, bankReference: null },
  ...values,
});

export const bookedOrder = (values: Partial<BookedOrder> = {}): BookedOrder => ({
  ...{ id: 5, status: 'DELIVERED', salesChannel: 'WEBSITE', recipientName: 'An Nguyễn', subtotalVnd: 2_000_000 },
  ...{ discountVnd: 200_000, shippingFeeVnd: 0, shippingDiscountVnd: 0, taxVnd: 0, totalVnd: 1_800_000 },
  items: [
    {
      ...{ id: 51, productId: 3, partnerId: null, productName: 'HG Aerial' },
      ...{ quantity: 2, unitPriceVnd: 1_000_000, stockCostVnd: null },
    },
  ],
  ...{ createdAt: AT, deliveredAt: AT, review: null },
  ...values,
});

const DAYS = { from: '2026-12-01', to: '2026-12-24', previousFrom: '2026-11-07', previousTo: '2026-11-30' };

const totals: PlacedOrders['current'] = {
  ...{ netSalesVnd: 15_000_000, grossSalesVnd: 15_050_000, discountVnd: 50_000, shippingDiscountVnd: 0 },
  ...{ shippingFeeVnd: 30_000, orders: 3, units: 4, aovVnd: 5_000_000, deliveredOrders: 2, deliveredUnits: 2 },
  ...{ deliveredSalesVnd: 3_000_000, createdOrders: 4, cancelledOrders: 1, newCustomers: 2, buyers: 3 },
  ...{ returningBuyers: 1, visitors: 20, productViews: 60, reviews: 0, ratingAverage: null },
};
const point = { netSalesVnd: 0, orders: 0, units: 0, cancelledOrders: 0, buyers: 0, newCustomers: 0, visitors: 5 };

const SOLD = { grossSalesVnd: 15_050_000, discountVnd: 50_000, shippingDiscountVnd: 0 };

export const placedOrders: PlacedOrders = {
  ...DAYS,
  granularity: 'day',
  current: totals,
  previous: { ...totals, orders: 2 },
  series: [{ ...point, key: '2026-12-01', productViews: 9, cartAdds: 1, ...SOLD }],
  previousSeries: [],
  funnel: { visitors: 20, productViewers: 15, cartSessions: 6, checkouts: 4, orders: 3, deliveredOrders: 2 },
  hours: [{ weekday: 6, hour: 21, orders: 3, units: 4, netSalesVnd: 15_000_000 }],
  orderValues: [
    { from: 1_000_000, to: 2_000_000, count: 2, amountVnd: 3_000_000 },
    { from: 10_000_000, to: null, count: 1, amountVnd: 12_000_000 },
  ],
  orderSizes: [{ from: 1, to: 2, count: 2, amountVnd: 3_000_000 }],
  promotions: {
    ...{ memberVnd: 50_000, voucherVnd: 0, rankVnd: 0, unclassifiedVnd: 0, shippingVnd: 0 },
    codes: [{ code: null, orders: 1, discountVnd: 50_000 }],
    withDiscount: { orders: 1, units: 1, netSalesVnd: 1_000_000 },
    withoutDiscount: { orders: 2, units: 3, netSalesVnd: 14_000_000 },
  },
  operations: {
    statuses: [{ label: 'DELIVERED', count: 2, amountVnd: 3_000_000 }],
    ...{ paymentStatuses: [], paymentPlans: [], fulfillmentMethods: [], shippingPayers: [], channels: [] },
    sources: [{ label: 'zalo', count: 3, amountVnd: 15_000_000 }],
    cancelReasons: [{ label: 'changed_mind', count: 1, amountVnd: 1_000_000 }],
    ...{ returnStatuses: [], confirmHours: [], confirmHoursAverage: null, deliveryDays: [], deliveryDaysAverage: 2.5 },
  },
  searches: [{ query: 'sazabi', count: 3 }],
};

const soldOut: RankedProduct = {
  ...{ productId: 5, name: 'Zaku II', imageUrl: '/zaku.webp', stock: 0, isArchived: false, isDuplicate: false },
  ...{ units: 1, netSalesVnd: 900_000, views: 7, cartAdds: 2, wishes: 1, soldIn90Days: 4, costVnd: null },
};
export const productStatistics: ProductStatistics = {
  ...DAYS,
  ...{ bestSellers: [soldOut], viewedNotSold: [], toRestock: [soldOut], mostWished: [], interest: [soldOut] },
  categories: [{ label: '', count: 1, amountVnd: 900_000 }],
  ...{ brands: [], conditions: [], priceBands: [], categoryProfits: [] },
  profit: { netSalesVnd: 0, costVnd: 0, grossProfitVnd: 0, coveredUnits: 0, units: 1 },
  recommendations: { impressions: 40, clicks: 4, cartAdds: 1 },
  stock: {
    ...{ listed: 8, inStock: 7, outOfStock: 1, units: 12, valueAtCostVnd: 6_000_000, slowMovers: 2 },
    ...{ ageDays: [], byCategory: [] },
  },
};

export const customerOf = (values: Partial<Customer> = {}): Customer => ({
  ...{ userId: 1, name: 'Lê Bảo', email: 'bao@test.example', phone: null, gender: null, joinedAt: AT },
  ...{ signup: 'email', segment: 'new', tier: 'MEMBER', pointsAvailable: 10, pointsLifetime: 10 },
  ...{ orders: 1, spentVnd: 1_000_000, firstOrderAt: AT, lastOrderAt: AT, cancelledOrders: 0, returns: 0 },
  ...{ reviews: 0, wishes: 0, restockAlerts: 0, lastSeenAt: AT, province: 'Hà Nội', firstSource: 'zalo' },
  ...{ periodOrders: 1, periodSpentVnd: 1_000_000, visits: 2, productViews: 6, cartAdds: 1, searches: 0 },
  interests: ['Sazabi'],
  ...values,
});
export const customerStatistics: CustomerStatistics = {
  ...DAYS,
  customers: [customerOf(), customerOf({ userId: 2, name: 'Nguyễn Đức Ân', segment: 'at_risk', orders: 2 })],
  cohorts: [{ month: '2026-12', accounts: 2, buyers: 2, repeatBuyers: 1, spentVnd: 2_000_000 }],
  points: { earned: 20, used: 0 },
  provinces: [{ name: null, orders: 1, netSalesVnd: 1_000_000 }],
  checkouts: {
    ...{ started: 4, completed: 3 },
    abandoned: [{ userId: 2, name: 'Nguyễn Đức Ân', items: ['Zaku II'], totalVnd: 900_000, createdAt: AT }],
  },
};
