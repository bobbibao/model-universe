// The shop's statistics page (admin/analytics): shared shapes and the pure arithmetic both sides use. Every figure is
// computed on the server from the shop's own records; the page only formats it. Days are shop days (Vietnam time).

export type Granularity = 'day' | 'month';

export interface AnalyticsTotals {
  // Orders placed in the period (not cancelled): their goods after discounts, count and units.
  netSalesVnd: number;
  grossSalesVnd: number;
  orders: number;
  units: number;
  aovVnd: number | null;
  // Orders delivered in the period (by delivery date): count, units and goods value.
  deliveredOrders: number;
  deliveredUnits: number;
  deliveredSalesVnd: number;
  // Every order created in the period, cancelled ones included, and the cancelled share.
  createdOrders: number;
  cancelledOrders: number;
  discountVnd: number;
  shippingDiscountVnd: number;
  newCustomers: number;
  buyers: number;
  returningBuyers: number;
  // Browsing sessions that viewed a product, category or searched.
  visitors: number;
  productViews: number;
  reviews: number;
  ratingAverage: number | null;
}

export interface SeriesPoint {
  key: string;
  netSalesVnd: number;
  orders: number;
  units: number;
  visitors: number;
  // Goods at list price, the order discount and the shipping support of the bucket's orders (not cancelled).
  grossSalesVnd: number;
  discountVnd: number;
  shippingDiscountVnd: number;
  // Orders created in the bucket that were later cancelled.
  cancelledOrders: number;
  buyers: number;
  newAccounts: number;
  productViews: number;
  cartAdds: number;
}

// Orders, units and sales of one weekday (0 = Monday) or one hour of the day, Vietnam time.
export interface TimeSlot {
  orders: number;
  units: number;
  netSalesVnd: number;
}

// A product on the interest map: how much it was looked at against how much it sold in the period.
export interface ProductPoint {
  productId: number;
  name: string;
  views: number;
  cartAdds: number;
  units: number;
  netSalesVnd: number;
  stock: number;
}

export interface RankedProduct {
  productId: number;
  name: string;
  imageUrl: string | null;
  units: number;
  netSalesVnd: number;
  views: number;
  cartAdds: number;
  wishlists?: number;
  // At the product's current purchase price; null when the price is not recorded (or a partner's consigned kit).
  costVnd?: number | null;
  stock?: number;
  // Units sold in the last 90 days, whatever the period (restock list).
  sold90d?: number;
}

// A checkout that reached payment and was never paid, newest per customer: worth a follow-up message.
export interface AbandonedCheckout {
  userId: number;
  name: string;
  items: string;
  totalVnd: number;
  at: string;
  status: string;
}

// Where a customer stands at the end of the period, from their orders and browsing.
export type CustomerSegment = 'new' | 'active' | 'atRisk' | 'lapsed' | 'browsing' | 'dormant';

// Order recency thresholds (days before the end of the period) of the segments.
export const ACTIVE_DAYS = 90;
export const AT_RISK_DAYS = 180;
// A registered customer who never ordered but browsed this recently is still interested.
export const BROWSING_DAYS = 30;

// One customer account, everything the shop knows about them up to the end of the period. `period*` figures, views,
// cart adds and searches count the period only; the rest is lifetime.
export interface CustomerProfile {
  userId: number;
  name: string;
  email: string;
  phone: string | null;
  gender: 'M' | 'F' | null;
  joinedAt: string;
  signup: 'google' | 'email';
  segment: CustomerSegment;
  tier: string;
  pointsAvailable: number;
  pointsLifetime: number;
  orders: number;
  spentVnd: number;
  aovVnd: number | null;
  firstOrderAt: string | null;
  lastOrderAt: string | null;
  daysSinceOrder: number | null;
  periodOrders: number;
  periodSpentVnd: number;
  cancelled: number;
  returns: number;
  reviews: number;
  visits: number;
  views: number;
  cartAdds: number;
  searches: number;
  wishlist: number;
  restockAlerts: number;
  lastSeenAt: string | null;
  province: string | null;
  firstSource: string | null;
  // The kits they looked at or put in the cart most in the period.
  interests: string;
}

export interface Slice {
  label: string;
  value: number;
  amountVnd?: number;
}

export interface AnalyticsReport {
  from: string;
  to: string;
  previousFrom: string;
  previousTo: string;
  days: number;
  granularity: Granularity;
  generatedAt: string;
  current: AnalyticsTotals;
  previous: AnalyticsTotals;
  series: SeriesPoint[];
  previousSeries: SeriesPoint[];
  funnel: {
    visitors: number;
    productViewers: number;
    cartSessions: number;
    checkouts: number;
    orders: number;
    delivered: number;
  };
  // Orders per weekday (0 = Monday) and hour, Vietnam time.
  heatmap: number[][];
  sales: {
    byWeekday: TimeSlot[];
    byHour: TimeSlot[];
    // Orders by the value of their goods after discounts, and by the number of units in them.
    orderValueBands: Slice[];
    itemsPerOrder: Slice[];
    shippingFeeVnd: number;
  };
  products: {
    topBySales: RankedProduct[];
    viewedNotSold: RankedProduct[];
    categories: Slice[];
    brands: Slice[];
    stock: {
      listed: number;
      inStock: number;
      outOfStock: number;
      units: number;
      valueAtCostVnd: number;
      slowMovers: number;
    };
    // Sold-out kits customers still look at, add to carts or wishlists: what to buy in again.
    restock: RankedProduct[];
    mostWished: RankedProduct[];
    priceBands: Slice[];
    conditions: Slice[];
    // Estimated gross profit of the period's sales at current purchase prices; `coveredUnits` of `units` have a price.
    profit: { netSalesVnd: number; costVnd: number; grossProfitVnd: number; coveredUnits: number; units: number };
    recommendations: { impressions: number; clicks: number; cartAdds: number };
    // In-stock listings by days since they were listed (value at cost), and stock by category.
    stockAge: Slice[];
    stockByCategory: Slice[];
    // Gross profit by category at current purchase prices (lines with a purchase price only).
    categoryProfit: Slice[];
    interestMap: ProductPoint[];
  };
  customers: {
    top: { userId: number; name: string; orders: number; spentVnd: number }[];
    // Every customer account (newest activity first), and what follows from them.
    profiles: CustomerProfile[];
    // Signup month cohorts, the last 12 months with accounts.
    cohorts: { month: string; accounts: number; buyers: number; repeat: number; spentVnd: number }[];
    points: { earned: number; used: number; outstanding: number };
    provinces: Slice[];
    checkouts: {
      started: number;
      completed: number;
      abandoned: number;
      abandonedVnd: number;
      recent: AbandonedCheckout[];
    };
  };
  promotions: {
    breakdown: Slice[];
    codes: { code: string; orders: number; discountVnd: number }[];
    pointsRedeemed: number;
    // Orders that used any discount against orders that paid full price.
    withDiscount: { orders: number; netSalesVnd: number; units: number };
    withoutDiscount: { orders: number; netSalesVnd: number; units: number };
  };
  operations: {
    fulfillment: Slice[];
    paymentPlans: Slice[];
    channels: Slice[];
    sources: Slice[];
    cancelReasons: Slice[];
    confirmHoursAverage: number | null;
    deliveryDaysAverage: number | null;
    returns: number;
    // The current state of the period's orders (cancelled included).
    statuses: Slice[];
    paymentStatuses: Slice[];
    shippingPayers: Slice[];
    // Time to confirm (hours) and to deliver (days), in bands.
    confirmBands: Slice[];
    deliveryBands: Slice[];
    returnStatuses: Slice[];
  };
  searches: { query: string; count: number }[];
}

const DAY_MS = 86_400_000;

// Periods longer than this are drawn per month, shorter ones per day.
export const DAILY_LIMIT_DAYS = 92;

export const granularityOf = (days: number): Granularity => (days > DAILY_LIMIT_DAYS ? 'month' : 'day');

// The bucket keys of a period (YYYY-MM-DD per day, YYYY-MM per month), oldest first.
export function bucketKeys(from: string, to: string, granularity: Granularity): string[] {
  const keys: string[] = [];
  for (let time = Date.parse(from); time <= Date.parse(to); time += DAY_MS) {
    const key = new Date(time).toISOString().slice(0, granularity === 'day' ? 10 : 7);
    if (keys[keys.length - 1] !== key) keys.push(key);
  }
  return keys;
}

// Percentage change against the previous period; null when the previous value is 0 or missing (nothing to compare).
export const changePercent = (now: number | null | undefined, before: number | null | undefined): number | null =>
  now === null || now === undefined || before === null || before === undefined || before === 0
    ? null
    : ((now - before) / Math.abs(before)) * 100;

// A share in percent with one decimal, 0 when the whole is 0.
export const sharePercent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0);

// Whole days between two instants (0 for the same instant), never negative.
export const daysBetween = (from: string | Date, to: string | Date) =>
  Math.max(0, Math.floor((new Date(to).getTime() - new Date(from).getTime()) / DAY_MS));

// The segment of a customer at `end`: by the recency of their last order, else by whether they still browse.
export function customerSegment(
  profile: Pick<CustomerProfile, 'orders' | 'firstOrderAt' | 'lastOrderAt' | 'lastSeenAt'>,
  periodStart: string | Date,
  end: string | Date,
): CustomerSegment {
  if (!profile.orders || !profile.lastOrderAt) {
    return profile.lastSeenAt && daysBetween(profile.lastSeenAt, end) <= BROWSING_DAYS ? 'browsing' : 'dormant';
  }
  if (profile.firstOrderAt && new Date(profile.firstOrderAt) >= new Date(periodStart)) return 'new';
  const days = daysBetween(profile.lastOrderAt, end);
  return days <= ACTIVE_DAYS ? 'active' : days <= AT_RISK_DAYS ? 'atRisk' : 'lapsed';
}

export const median = (values: number[]) => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};
