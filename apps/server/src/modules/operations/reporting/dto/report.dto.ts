import { z } from 'zod';
import { personal } from '#platform/http/personal.js';
import { periodQueryFields } from '#platform/http/request.schema.js';
import { PROFIT_COST_CATEGORIES } from '../../finance/index.js';

const MAX_MONTHS = 24;
const MAX_LIMIT = 20;

export const businessReportQuerySchema = z.object(periodQueryFields);
export type BusinessReportQueryDto = z.output<typeof businessReportQuerySchema>;

export const monthlyFiguresQuerySchema = z.object({
  /** How many months, this one included. */
  months: z.coerce.number().int().min(1).max(MAX_MONTHS).default(12),
});
export type MonthlyFiguresQueryDto = z.output<typeof monthlyFiguresQuerySchema>;

export const bestQuerySchema = z.object({ limit: z.coerce.number().int().min(1).max(MAX_LIMIT).default(8) });
export type BestQueryDto = z.output<typeof bestQuerySchema>;

const soldProductsSchema = z.array(
  z.object({ productId: z.int(), name: z.string(), quantity: z.int(), merchandiseVnd: z.int() }),
);

/** `null` stands for what cannot be known yet; `quality` says why. */
const periodSummarySchema = z
  .object({
    orders: z.int(),
    soldUnits: z.int(),
    soldMerchandiseVnd: z.int(),
    grossMerchandiseVnd: z.int().nullable(),
    markdownVnd: z.int().nullable(),
    orderDiscountVnd: z.int(),
    merchandiseRefundVnd: z.int(),
    shippingSupportVnd: z.int(),
    netShippingVnd: z.int(),
    netMerchandiseVnd: z.int(),
    netRevenueVnd: z.int(),
    verifiedCashNetVnd: z.int(),
    cogsVnd: z.int().nullable(),
    knownCogsVnd: z.int(),
    expenseVnd: z.int(),
    profitVnd: z.int().nullable(),
    marginPercent: z.number().nullable(),
    aovVnd: z.int().nullable(),
    cancelledOrders: z.int(),
    refundedOrders: z.int(),
    quality: z.object({
      missingCostUnits: z.int(),
      missingRestockUnits: z.int(),
      missingListUnits: z.int(),
      unreviewedOrders: z.int(),
      partnerUnits: z.int(),
      mismatchOrders: z.int(),
      missingDeliveryDates: z.int(),
    }),
    promotions: z.object({
      memberVnd: z.int(),
      voucherVnd: z.int(),
      rankVnd: z.int(),
      unclassifiedVnd: z.int(),
      shippingSupportVnd: z.int(),
      totalVnd: z.int().nullable(),
      confirmedShopFundedVnd: z.int(),
    }),
    expenseGroups: z.array(z.object({ category: z.enum(PROFIT_COST_CATEGORIES), amountVnd: z.int() })),
    topProductsByRevenue: soldProductsSchema,
    topProducts: soldProductsSchema,
  })
  .meta({ id: 'PeriodSummary' });

export const businessReportResponseSchema = z.object({
  from: z.iso.date(),
  to: z.iso.date(),
  previousFrom: z.iso.date(),
  previousTo: z.iso.date(),
  current: periodSummarySchema,
  /** The same number of days right before. */
  previous: periodSummarySchema,
  granularity: z.enum(['day', 'month']),
  series: z.array(
    z.object({
      date: z.iso.date(),
      netRevenueVnd: z.int(),
      profitVnd: z.int().nullable(),
      expenseVnd: z.int(),
      verifiedCashNetVnd: z.int(),
    }),
  ),
  stock: z.object({
    asOf: z.iso.datetime(),
    units: z.int(),
    referenceValueVnd: z.int(),
    uncostedUnits: z.int(),
    undatedUnits: z.int(),
    aging: z.array(z.object({ id: z.int(), name: z.string(), stock: z.int(), lastReceivedAt: z.iso.datetime() })),
  }),
});

export const monthlyFiguresResponseSchema = z.array(
  z.object({
    month: z.string(),
    revenueVnd: z.int(),
    orders: z.int(),
    discountVnd: z.int(),
    newCustomers: z.int(),
    importCostVnd: z.int(),
  }),
);

export const bestProductsResponseSchema = z.array(
  z.object({ productId: z.int(), name: z.string(), quantity: z.int(), revenueVnd: z.int() }),
);

export const bestCustomersResponseSchema = z.array(
  z.object({
    userId: z.int(),
    name: personal(z.string()),
    email: personal(z.string()),
    orders: z.int(),
    spentVnd: z.int(),
  }),
);

const slicesSchema = z.array(z.object({ label: z.string(), value: z.int() }));
export const distributionsResponseSchema = z.object({
  orderStatus: slicesSchema,
  categoryShare: slicesSchema,
  stockAvailability: z.object({ inStock: z.int(), outOfStock: z.int() }),
  userRoles: slicesSchema,
});

const waiting = z.int().min(0);
export const waitingWorkResponseSchema = z.object({
  returns: waiting,
  holds: waiting,
  buybacks: waiting,
  pawns: waiting,
  partners: waiting,
  partnerListings: waiting,
  contacts: waiting,
  pointClaims: waiting,
  priceApprovals: waiting,
  applicationProposals: waiting,
});
