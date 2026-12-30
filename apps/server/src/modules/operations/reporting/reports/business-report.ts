import { addDays } from '#common/domain/business-day.js';
import { type IPeriod, periodOf } from '#common/domain/period.js';
import { type CostCategory, PROFIT_COST_CATEGORIES } from '../../finance/index.js';

export interface IReportedLine {
  readonly id: number;
  readonly productId: number;
  readonly productName: string;
  readonly quantity: number;
  readonly unitPriceVnd: number;
  /** The list price when the order was placed; `null` when the order does not say. */
  readonly listPriceVnd: number | null;
  /** What these units cost by the stock, which sells the oldest first; `null` when it does not know. */
  readonly stockCostVnd: number | null;
  /** Goods of a partner: the shop does not earn their price. */
  readonly partnerId: number | null;
}

export interface IReportedOrder {
  readonly id: number;
  readonly status: 'PROCESSING' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED';
  readonly createdAt: Date;
  readonly deliveredAt: Date | null;
  readonly subtotalVnd: number;
  readonly discountVnd: number;
  readonly shippingFeeVnd: number;
  readonly shippingDiscountVnd: number;
  readonly taxVnd: number;
  readonly totalVnd: number;
  /** Of the voucher or, for older orders, the coupon. */
  readonly couponCode: string | null;
  readonly voucherVnd: number;
  readonly rankVnd: number;
  readonly isFundedByShop: boolean;
  readonly lines: readonly IReportedLine[];
  /** What an admin wrote down about its costs, the latest version. */
  readonly review: {
    readonly isComplete: boolean;
    /** By line; one left to the stock is missing. */
    readonly unitCostsVnd: ReadonlyMap<number, number>;
  } | null;
}

/** Everything the report adds up, for the period and the one before. */
export interface IReportFacts {
  /** Placed or delivered then. */
  readonly orders: readonly IReportedOrder[];
  readonly refunds: readonly {
    readonly orderId: number;
    readonly createdAt: Date;
    readonly merchandiseVnd: number;
    readonly shippingVnd: number;
  }[];
  /** Verified money in, and out as a negative amount. */
  readonly cash: readonly { readonly createdAt: Date; readonly amountVnd: number }[];
  /** Returned goods that are on the shelf again; `costVnd` is `null` when their cost is unknown. */
  readonly restocks: readonly {
    readonly restockedAt: Date;
    readonly quantity: number;
    readonly costVnd: number | null;
  }[];
  readonly expenses: readonly {
    readonly incurredAt: Date;
    readonly category: CostCategory;
    readonly amountVnd: number;
  }[];
}

interface ISoldProduct {
  readonly productId: number;
  readonly name: string;
  readonly quantity: number;
  readonly merchandiseVnd: number;
}

const TOP_PRODUCTS = 8;
/** Longer periods are drawn by month. */
const MAX_DAILY_POINTS = 62;
/** `MEMBER-<user id>`, the earlier monthly codes `M<yymm>-<user id>` and the first shared code. */
const MEMBER_CODE = /^(?:(?:M\d{4}|MEMBER)-\d+|MEMBER10)$/;

const sum = <T>(items: readonly T[], amountOf: (item: T) => number): number =>
  items.reduce((total, item) => total + amountOf(item), 0);

/** What the delivered goods are: their cost, the price cuts and the products. */
const countGoods = (delivered: readonly IReportedOrder[]) => {
  const products = new Map<number, ISoldProduct>();
  const count = { costVnd: 0, markdownVnd: 0, missingCostUnits: 0, missingListUnits: 0, partnerUnits: 0 };
  for (const { lines, review } of delivered)
    for (const line of lines) {
      const { quantity, unitPriceVnd, listPriceVnd, stockCostVnd } = line;
      const checkedUnitVnd = review?.unitCostsVnd.get(line.id);
      const costVnd = checkedUnitVnd === undefined ? stockCostVnd : checkedUnitVnd * quantity;
      if (costVnd === null) count.missingCostUnits += quantity;
      else count.costVnd += costVnd;
      if (listPriceVnd === null || listPriceVnd < unitPriceVnd) count.missingListUnits += quantity;
      else count.markdownVnd += (listPriceVnd - unitPriceVnd) * quantity;
      if (line.partnerId !== null) count.partnerUnits += quantity;
      const sold = products.get(line.productId);
      products.set(line.productId, {
        productId: line.productId,
        name: sold?.name ?? line.productName,
        quantity: (sold?.quantity ?? 0) + quantity,
        merchandiseVnd: (sold?.merchandiseVnd ?? 0) + quantity * unitPriceVnd,
      });
    }
  return { ...count, products: [...products.values()] };
};

/** The amounts of an order that do not add up make its period unreliable. */
const isInconsistent = (order: IReportedOrder): boolean =>
  sum(order.lines, ({ quantity, unitPriceVnd }) => quantity * unitPriceVnd) !== order.subtotalVnd ||
  order.discountVnd > order.subtotalVnd ||
  order.shippingDiscountVnd > order.shippingFeeVnd ||
  order.totalVnd !==
    order.subtotalVnd - order.discountVnd + order.shippingFeeVnd - order.shippingDiscountVnd + order.taxVnd;

/** Who the discounts of the delivered orders went to. */
const countPromotions = (delivered: readonly IReportedOrder[]) => {
  const givenByVoucher = ({ discountVnd, voucherVnd }: IReportedOrder) => Math.min(discountVnd, voucherVnd);
  const voucherVnd = sum(delivered, givenByVoucher);
  const memberVnd = sum(
    delivered.filter(({ couponCode }) => couponCode !== null && MEMBER_CODE.test(couponCode)),
    givenByVoucher,
  );
  const rankVnd = sum(delivered, (order) => Math.min(Math.max(0, order.discountVnd - order.voucherVnd), order.rankVnd));
  return {
    memberVnd,
    voucherVnd: voucherVnd - memberVnd,
    rankVnd,
    unclassifiedVnd: sum(delivered, ({ discountVnd }) => discountVnd) - voucherVnd - rankVnd,
    confirmedShopFundedVnd: sum(
      delivered.filter(({ isFundedByShop }) => isFundedByShop),
      ({ discountVnd, shippingDiscountVnd }) => discountVnd + shippingDiscountVnd,
    ),
  };
};

/**
 * Revenue counts when an order is delivered, money when the ledger verified it, a refund and an expense on their own
 * day. What cannot be known is `null`, never 0: a profit needs every cost.
 */
export const summarize = (facts: IReportFacts, { startsAt, endsAt }: Pick<IPeriod, 'startsAt' | 'endsAt'>) => {
  // Numbers: a chart asks this for every record and every day, and comparing two dates is much slower.
  const [start, end] = [startsAt.getTime(), endsAt.getTime()];
  const within = (at: Date | null): boolean => at !== null && at.getTime() >= start && at.getTime() < end;
  const delivered = facts.orders.filter(({ status, deliveredAt }) => status === 'DELIVERED' && within(deliveredAt));
  const refunds = facts.refunds.filter(({ createdAt }) => within(createdAt));
  const restocks = facts.restocks.filter(({ restockedAt }) => within(restockedAt));
  const lowersProfit = (category: CostCategory) => PROFIT_COST_CATEGORIES.some((known) => known === category);
  // Goods lower the profit when they are sold, as their cost; equipment is still there.
  const expenses = facts.expenses.filter(({ incurredAt, category }) => within(incurredAt) && lowersProfit(category));

  const goods = countGoods(delivered);
  const knownCostVnd = goods.costVnd - sum(restocks, ({ costVnd }) => costVnd ?? 0);
  const quality = {
    missingCostUnits: goods.missingCostUnits,
    missingRestockUnits: sum(
      restocks.filter(({ costVnd }) => costVnd === null),
      ({ quantity }) => quantity,
    ),
    missingListUnits: goods.missingListUnits,
    unreviewedOrders: delivered.filter(({ review }) => !review?.isComplete).length,
    partnerUnits: goods.partnerUnits,
    mismatchOrders: delivered.filter(isInconsistent).length,
    /** Delivered without a date: nobody knows which period they belong to. */
    missingDeliveryDates: facts.orders.filter(
      ({ status, deliveredAt, createdAt }) => status === 'DELIVERED' && deliveredAt === null && within(createdAt),
    ).length,
  };

  const soldMerchandiseVnd = sum(delivered, ({ subtotalVnd }) => subtotalVnd);
  const orderDiscountVnd = sum(delivered, ({ discountVnd }) => discountVnd);
  const merchandiseRefundVnd = sum(refunds, ({ merchandiseVnd }) => merchandiseVnd);
  const shippingSupportVnd = sum(delivered, ({ shippingDiscountVnd }) => shippingDiscountVnd);
  const netShippingVnd =
    sum(delivered, ({ shippingFeeVnd }) => shippingFeeVnd) -
    shippingSupportVnd -
    sum(refunds, ({ shippingVnd }) => shippingVnd);
  const netMerchandiseVnd = soldMerchandiseVnd - orderDiscountVnd - merchandiseRefundVnd;
  const netRevenueVnd = netMerchandiseVnd + netShippingVnd;
  const expenseVnd = sum(expenses, ({ amountVnd }) => amountVnd);
  if (![knownCostVnd, netRevenueVnd, expenseVnd].every(Number.isSafeInteger))
    throw new Error('The amounts of this period are too large to be added exactly.');

  // Unknown list prices only hide the price cuts, not the profit. A quiet day made a profit of 0: that is known.
  const { missingListUnits, ...gaps } = quality;
  const profitVnd = Object.values(gaps).every((count) => count === 0)
    ? netRevenueVnd - knownCostVnd - expenseVnd
    : null;
  const markdownVnd = missingListUnits > 0 ? null : goods.markdownVnd;
  const byRevenue = (a: ISoldProduct, b: ISoldProduct) => b.merchandiseVnd - a.merchandiseVnd;
  const byQuantity = (a: ISoldProduct, b: ISoldProduct) => b.quantity - a.quantity;
  const byId = (a: ISoldProduct, b: ISoldProduct) => a.productId - b.productId;
  return {
    orders: delivered.length,
    soldUnits: sum(goods.products, ({ quantity }) => quantity),
    soldMerchandiseVnd,
    grossMerchandiseVnd: markdownVnd === null ? null : soldMerchandiseVnd + markdownVnd,
    markdownVnd,
    orderDiscountVnd,
    merchandiseRefundVnd,
    shippingSupportVnd,
    netShippingVnd,
    netMerchandiseVnd,
    netRevenueVnd,
    verifiedCashNetVnd: sum(
      facts.cash.filter(({ createdAt }) => within(createdAt)),
      ({ amountVnd }) => amountVnd,
    ),
    cogsVnd: quality.missingCostUnits || quality.missingRestockUnits ? null : knownCostVnd,
    knownCogsVnd: knownCostVnd,
    expenseVnd,
    profitVnd,
    marginPercent: profitVnd !== null && netRevenueVnd > 0 ? (profitVnd / netRevenueVnd) * 100 : null,
    aovVnd: delivered.length ? Math.round((soldMerchandiseVnd - orderDiscountVnd) / delivered.length) : null,
    cancelledOrders: facts.orders.filter(({ status, createdAt }) => status === 'CANCELLED' && within(createdAt)).length,
    refundedOrders: new Set(refunds.map(({ orderId }) => orderId)).size,
    quality,
    promotions: {
      ...countPromotions(delivered),
      shippingSupportVnd,
      totalVnd: markdownVnd === null ? null : markdownVnd + orderDiscountVnd + shippingSupportVnd,
    },
    expenseGroups: PROFIT_COST_CATEGORIES.map((category) => ({
      category,
      amountVnd: sum(
        expenses.filter((expense) => expense.category === category),
        ({ amountVnd }) => amountVnd,
      ),
    })),
    topProductsByRevenue: goods.products
      .toSorted((a, b) => byRevenue(a, b) || byQuantity(a, b) || byId(a, b))
      .slice(0, TOP_PRODUCTS),
    topProducts: goods.products
      .toSorted((a, b) => byQuantity(a, b) || byRevenue(a, b) || byId(a, b))
      .slice(0, TOP_PRODUCTS),
  };
};
export type PeriodSummary = ReturnType<typeof summarize>;

/** The same number of days right before it. */
export const periodBefore = ({ from, days }: IPeriod): IPeriod =>
  periodOf({ from: addDays(from, -days), to: addDays(from, -1) });

const lastDayOfMonth = (day: string): string =>
  new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 0)).toISOString().slice(0, 'YYYY-MM-DD'.length);

/** One point a day, or a month for a long period; the first and the last month can be cut. */
export const seriesOf = (facts: IReportFacts, { from, to, days }: IPeriod) => {
  const granularity = days > MAX_DAILY_POINTS ? ('month' as const) : ('day' as const);
  const points = [];
  for (let day = from; day <= to;) {
    const end = granularity === 'month' ? lastDayOfMonth(day) : day;
    const last = end < to ? end : to;
    const { netRevenueVnd, profitVnd, expenseVnd, verifiedCashNetVnd } = summarize(
      facts,
      periodOf({ from: day, to: last }),
    );
    points.push({ date: day, netRevenueVnd, profitVnd, expenseVnd, verifiedCashNetVnd });
    day = addDays(last, 1);
  }
  return { granularity, points };
};
