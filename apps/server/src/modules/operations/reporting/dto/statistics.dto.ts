import { MEMBER_TIERS } from '@mu/domain';
import { z } from 'zod';
import { personal } from '#platform/http/personal.js';
import { CUSTOMER_SEGMENTS } from '../reports/statistics.js';

const time = z.iso.datetime();
const slices = z.array(z.object({ label: z.string(), count: z.int(), amountVnd: z.int() }));
/** `from` is included, `to` is not. */
const bands = z.array(z.object({ from: z.number(), to: z.number().nullable(), count: z.int(), amountVnd: z.int() }));
const periodFields = {
  from: z.iso.date(),
  to: z.iso.date(),
  previousFrom: z.iso.date(),
  previousTo: z.iso.date(),
};

const totalsSchema = z
  .object({
    /** The goods after the discounts, of orders placed and not cancelled. */
    netSalesVnd: z.int(),
    grossSalesVnd: z.int(),
    discountVnd: z.int(),
    shippingDiscountVnd: z.int(),
    shippingFeeVnd: z.int(),
    orders: z.int(),
    units: z.int(),
    aovVnd: z.int().nullable(),
    /** By the day of the delivery. */
    deliveredOrders: z.int(),
    deliveredUnits: z.int(),
    deliveredSalesVnd: z.int(),
    createdOrders: z.int(),
    cancelledOrders: z.int(),
    newCustomers: z.int(),
    buyers: z.int(),
    returningBuyers: z.int(),
    visitors: z.int(),
    productViews: z.int(),
    reviews: z.int(),
    ratingAverage: z.number().nullable(),
  })
  .meta({ id: 'PlacedOrderTotals' });

const series = z.array(
  z.object({
    /** `YYYY-MM-DD`, or `YYYY-MM` for a long period. */
    key: z.string(),
    netSalesVnd: z.int(),
    grossSalesVnd: z.int(),
    discountVnd: z.int(),
    shippingDiscountVnd: z.int(),
    orders: z.int(),
    units: z.int(),
    cancelledOrders: z.int(),
    buyers: z.int(),
    newCustomers: z.int(),
    visitors: z.int(),
    productViews: z.int(),
    cartAdds: z.int(),
  }),
);
const discountedSchema = z.object({ orders: z.int(), units: z.int(), netSalesVnd: z.int() });

export const placedOrdersResponseSchema = z.object({
  ...periodFields,
  granularity: z.enum(['day', 'month']),
  current: totalsSchema,
  previous: totalsSchema,
  series,
  /** Of the period before; it can have a point more or less. */
  previousSeries: series,
  /** Visits for the first three, customers for checkouts. */
  funnel: z.object({
    visitors: z.int(),
    productViewers: z.int(),
    cartSessions: z.int(),
    checkouts: z.int(),
    orders: z.int(),
    deliveredOrders: z.int(),
  }),
  /** Only the hours with orders; weekday 0 is Monday, in Vietnam. */
  hours: z.array(z.object({ weekday: z.int(), hour: z.int(), orders: z.int(), units: z.int(), netSalesVnd: z.int() })),
  orderValues: bands,
  orderSizes: bands,
  promotions: z.object({
    memberVnd: z.int(),
    voucherVnd: z.int(),
    rankVnd: z.int(),
    /** Of old orders that kept no details. */
    unclassifiedVnd: z.int(),
    shippingVnd: z.int(),
    /** `null` stands for the personal codes of all members. */
    codes: z.array(z.object({ code: z.string().nullable(), orders: z.int(), discountVnd: z.int() })),
    withDiscount: discountedSchema,
    withoutDiscount: discountedSchema,
  }),
  operations: z.object({
    /** Cancelled orders included. */
    statuses: slices,
    paymentStatuses: slices,
    paymentPlans: slices,
    fulfillmentMethods: slices,
    shippingPayers: slices,
    channels: slices,
    sources: slices,
    cancelReasons: slices,
    returnStatuses: slices,
    confirmHours: bands,
    confirmHoursAverage: z.number().nullable(),
    deliveryDays: bands,
    deliveryDaysAverage: z.number().nullable(),
  }),
  searches: z.array(z.object({ query: z.string(), count: z.int() })),
});
export type PlacedOrdersDto = z.output<typeof placedOrdersResponseSchema>;

const rankedProducts = z.array(
  z
    .object({
      productId: z.int(),
      name: z.string(),
      imageUrl: z.string(),
      stock: z.int(),
      isArchived: z.boolean(),
      /** Shown as part of another listing. */
      isDuplicate: z.boolean(),
      units: z.int(),
      netSalesVnd: z.int(),
      views: z.int(),
      cartAdds: z.int(),
      wishes: z.int(),
      /** Whatever the period. */
      soldIn90Days: z.int(),
      /** At the cost of today; `null` when it is unknown or the goods are a partner's. */
      costVnd: z.int().nullable(),
    })
    .meta({ id: 'RankedProduct' }),
);
export const productStatisticsResponseSchema = z.object({
  ...periodFields,
  bestSellers: rankedProducts,
  viewedNotSold: rankedProducts,
  /** Sold out, and customers still ask for them. */
  toRestock: rankedProducts,
  mostWished: rankedProducts,
  /** What was looked at or sold most, to compare the two. */
  interest: rankedProducts,
  categories: slices,
  brands: slices,
  conditions: slices,
  priceBands: bands,
  /** An estimate at the costs of today, only of units with a known cost. */
  profit: z.object({
    netSalesVnd: z.int(),
    costVnd: z.int(),
    grossProfitVnd: z.int(),
    coveredUnits: z.int(),
    units: z.int(),
  }),
  categoryProfits: slices,
  recommendations: z.object({ impressions: z.int(), clicks: z.int(), cartAdds: z.int() }),
  /** Of now, not of the period. */
  stock: z.object({
    listed: z.int(),
    inStock: z.int(),
    outOfStock: z.int(),
    units: z.int(),
    valueAtCostVnd: z.int(),
    /** In stock and not sold for 60 days. */
    slowMovers: z.int(),
    ageDays: bands,
    byCategory: slices,
  }),
});
export type ProductStatisticsDto = z.output<typeof productStatisticsResponseSchema>;

const customerSchema = z
  .object({
    userId: z.int(),
    name: personal(z.string()),
    email: personal(z.string()),
    phone: personal(z.string().nullable()),
    gender: z.enum(['M', 'F']).nullable(),
    joinedAt: time,
    signup: z.enum(['google', 'email']),
    segment: z.enum(CUSTOMER_SEGMENTS),
    tier: z.enum(MEMBER_TIERS.map(({ name }) => name)),
    pointsAvailable: z.int(),
    pointsLifetime: z.int(),
    /** Until the end of the period. */
    orders: z.int(),
    spentVnd: z.int(),
    firstOrderAt: time.nullable(),
    lastOrderAt: time.nullable(),
    cancelledOrders: z.int(),
    returns: z.int(),
    reviews: z.int(),
    wishes: z.int(),
    restockAlerts: z.int(),
    lastSeenAt: time.nullable(),
    province: z.string().nullable(),
    firstSource: z.string().nullable(),
    /** In the period only, like all below. */
    periodOrders: z.int(),
    periodSpentVnd: z.int(),
    visits: z.int(),
    productViews: z.int(),
    cartAdds: z.int(),
    searches: z.int(),
    interests: z.array(z.string()),
  })
  .meta({ id: 'CustomerStatistics' });

export const customerStatisticsResponseSchema = z.object({
  ...periodFields,
  /** The last active first, 2,000 at most. */
  customers: z.array(customerSchema),
  /** Accounts by the month they were opened, the latest first; what they bought until the end of the period. */
  cohorts: z.array(
    z.object({ month: z.string(), accounts: z.int(), buyers: z.int(), repeatBuyers: z.int(), spentVnd: z.int() }),
  ),
  points: z.object({ earned: z.int(), used: z.int() }),
  /** `null` is a pickup at the shop or a meeting. */
  provinces: z.array(z.object({ name: z.string().nullable(), orders: z.int(), netSalesVnd: z.int() })),
  checkouts: z.object({
    started: z.int(),
    completed: z.int(),
    /** The last one of each customer who never paid and ordered nothing since, the latest first. */
    abandoned: z.array(
      z.object({ userId: z.int(), name: z.string(), items: z.array(z.string()), totalVnd: z.int(), createdAt: time }),
    ),
  }),
});
export type CustomerStatisticsDto = z.output<typeof customerStatisticsResponseSchema>;
