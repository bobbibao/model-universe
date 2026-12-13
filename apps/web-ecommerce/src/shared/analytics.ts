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
}

export interface RankedProduct {
  productId: number;
  name: string;
  imageUrl: string | null;
  units: number;
  netSalesVnd: number;
  views: number;
  cartAdds: number;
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
  funnel: { visitors: number; productViewers: number; cartSessions: number; orders: number; delivered: number };
  // Orders per weekday (0 = Monday) and hour, Vietnam time.
  heatmap: number[][];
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
  };
  customers: {
    top: { userId: number; name: string; orders: number; spentVnd: number }[];
    provinces: Slice[];
  };
  promotions: {
    breakdown: Slice[];
    codes: { code: string; orders: number; discountVnd: number }[];
    pointsRedeemed: number;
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
