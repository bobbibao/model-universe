import { type Method } from './api-client.ts';

/** URLs that others call: the agent and the providers. They stay as they are, and so do the agent's answers. */
export const CALLED_BY_OTHERS =
  /^\/api\/(?:agent\/v1|auth\/google|payments\/(?:payos\/webhook|bank\/confirmation)|shipping\/superai\/webhook)\b/;

const ID = String.raw`(\d+)`;
/** An id that no record has. */
const NO_RECORD = 999_999_999;

/** Routes with a new name: today's `<method> <path>` below /api, and the new server's below /api/v1. */
const RENAMED: readonly (readonly [string, string])[] = [
  // Orders, their payment and their delivery.
  [`GET orders/${ID}/payment-status`, 'GET orders/$1/payment'],
  [`GET orders/${ID}/tracking`, 'GET orders/$1/shipments'],
  [`POST orders/${ID}/refund-request`, 'POST orders/$1/refunds'],
  [`POST admin/orders/${ID}/prepayment`, 'POST admin/orders/$1/prepayments'],
  [`POST admin/orders/${ID}/payment-status`, 'POST admin/orders/$1/payment/reconcile'],
  [`GET admin/orders/${ID}/package(?:-plan)?`, 'GET admin/orders/$1/shipments'],
  [`POST admin/orders/shipments/${ID}/cancel`, 'POST admin/orders/{order}/shipments/$1/cancel'],
  [`POST admin/orders/shipments/${ID}/events`, 'POST admin/orders/{order}/shipments/$1/status'],
  [`POST admin/orders/${ID}/tracking`, 'POST admin/orders/$1/shipments/refresh'],
  ['POST admin/orders/direct-sale', 'POST admin/direct-sales'],
  ['GET admin/orders/direct-sale/customers', 'GET admin/direct-sales/customers'],
  // Staff pick the goods from the list of products.
  ['GET admin/orders/direct-sale/products', 'GET admin/products'],
  [`POST admin/loyalty/orders/${ID}/refunds`, 'POST admin/orders/$1/sale-refunds'],
  ['POST shipping/quote', 'POST cart/delivery'],
  ['GET shipping/geocode', 'GET shipping/address-suggestions'],
  ['GET shipping/provinces2', 'GET shipping/provinces'],
  ['GET shipping/communes2', 'GET shipping/communes'],
  ['GET admin/shipping/(?:origin|packing|showroom)', 'GET admin/shipping/setup'],
  ['POST admin/shipping/cartons', 'PUT admin/shipping/cartons'],
  ['POST admin/shipping/superai/webhook', 'POST admin/shipping/webhook'],

  // Refunds.
  ['GET admin/commerce/money-operations', 'GET admin/refunds'],
  ['GET admin/commerce/money-operations/source', 'GET admin/orders/{order}/refund-to-source'],
  ['POST admin/commerce/money-operations/refund-to-source', 'POST admin/orders/{order}/refund-to-source'],
  [`POST admin/commerce/money-operations/${ID}/payos/send`, 'POST admin/refunds/$1/payout'],
  [`POST admin/commerce/money-operations/${ID}/payos/sync`, 'POST admin/refunds/$1/payout/check'],
  [`POST admin/commerce/money-operations/${ID}/decision`, 'POST admin/refunds/$1/decision'],

  // Holds and returns.
  [`POST reservations/${ID}/refund-request`, 'POST reservations/$1/refunds'],
  [`POST reservations/${ID}/sync-payment`, 'POST reservations/$1/payment/reconcile'],
  [`POST admin/reservations/${ID}/payment`, 'POST admin/reservations/$1/payments'],
  [`GET admin/returns/${ID}/resolution`, 'GET admin/returns/$1'],

  // Files.
  ['POST evidence', 'POST uploads'],
  [`GET evidence/${ID}`, 'GET files/$1'],

  // The catalogue, its prices and its stock.
  [`GET products/${ID}/recommendations`, 'GET products/$1/related'],
  ['GET product-condition-tree', 'GET condition-nodes'],
  ['GET product-condition-tree/families', 'GET model-families'],
  ['POST product-condition-tree/match', 'POST condition-cases/match'],
  ['GET product-conditions', 'GET condition-types'],
  ['(GET|POST) admin/product-condition-tree', '$1 admin/condition-nodes'],
  [`PUT admin/product-condition-tree/${ID}`, 'PATCH admin/condition-nodes/$1'],
  [`DELETE admin/product-condition-tree/${ID}`, 'DELETE admin/condition-nodes/$1'],
  ['(GET|POST) admin/product-conditions', '$1 admin/condition-types'],
  [String.raw`PUT admin/product-conditions/(\w+)`, 'PATCH admin/condition-types/$1'],
  [String.raw`DELETE admin/product-conditions/(\w+)`, 'DELETE admin/condition-types/$1'],
  [`PUT admin/products/${ID}`, 'PATCH admin/products/$1'],
  [`POST admin/products/${ID}/stock-adjustment`, 'POST admin/stock-adjustments'],
  ['POST admin/products/bulk-stock-adjustment', 'POST admin/stock-adjustments'],
  [`POST admin/products/${ID}/transfer-condition`, 'POST admin/stock-transfers'],
  [`POST admin/products/${ID}/verify-ownership`, 'POST admin/products/$1/ownership'],
  ['POST admin/uploads/images', 'POST admin/products/pictures'],
  ['POST admin/sales/weekly-rule', 'PUT admin/sales/weekly-rule'],
  ['GET admin/pricing/records', 'GET admin/pricing/products'],
  [`GET admin/pricing/coupons/${ID}/simulate`, 'GET admin/coupons/{code}/simulation'],
  [`POST admin/pricing/records/\\w+/${ID}/approve`, 'POST admin/pricing/costs/$1/approval'],
  [`POST admin/pricing/records/\\w+/${ID}/retire`, 'POST admin/pricing/costs/$1/withdrawal'],
  [`POST admin/pricing/targets/${ID}/approve`, 'POST admin/pricing/products/$1/selling-price/approval'],
  [`POST admin/pricing/deliveries/${ID}/retry`, 'PUT admin/notifications/deliveries/$1/retry'],

  ['POST admin/pricing/records/price', `POST admin/pricing/products/${NO_RECORD}/selling-price/approval`],
  ['POST admin/pricing/records/cost', `POST admin/pricing/products/${NO_RECORD}/costs`],
  ['POST admin/pricing/calculate', 'GET admin/coupons/calculator'],
  ['GET admin/pricing/reconciliation', 'GET admin/finance/differences'],
  ['GET admin/pricing/alerts', 'GET admin/notifications/alerts'],
  [`POST admin/pricing/alerts/${ID}/resolve`, 'PUT admin/notifications/alerts/$1/resolution'],

  // What customers wish for, wait for and write.
  ['GET notifications/restocks', 'GET restocks'],
  [`POST notifications/restocks/${ID}`, 'PUT restocks/$1'],
  ['GET products/reviews/latest', 'GET reviews/latest'],

  ['GET admin/recommendations/analytics', 'GET admin/recommendations/report'],
  ['(GET|PUT) admin/recommendations/config', '$1 admin/recommendations/settings'],

  // Policies, reports, notices and the market.
  ['GET admin/commerce/policies', 'GET admin/policies'],
  [String.raw`POST admin/commerce/policies/(\w+)/approve`, 'POST admin/policies/$1/approval'],
  ['GET admin/finance/report', 'GET admin/reports/business'],
  ['GET admin/dashboard/(distributions|monthly)', 'GET admin/reports/$1'],
  ['GET admin/dashboard/top-(customers|products)', 'GET admin/reports/best-$1'],
  [`DELETE admin/finance/cost-types/${ID}`, 'POST admin/finance/cost-types/$1/remove'],
  [`POST admin/finance/orders/${ID}/reconcile`, 'POST admin/finance/orders/$1/reviews'],
  ['GET (?:reservations|pawn|buyback)/notifications', 'GET notifications'],
  [`POST notifications/${ID}/read`, 'PUT notifications/$1/read'],
  ['GET admin/live-alerts', 'GET admin/notifications/alerts/live'],
  [String.raw`PUT admin/agent/settings/[\w.]+`, 'PUT admin/agent/settings'],
  ['GET admin/agent/audit', 'GET admin/agent/actions'],
  ['GET admin/agent/campaigns', 'GET admin/marketing/campaigns'],
  ['GET admin/agent/campaigns/scorecard', 'GET admin/marketing/scorecard'],
  ['POST admin/agent/campaigns/ads/pause-all', 'POST admin/marketing/ads/pause'],
  [String.raw`POST admin/agent/campaigns/([\w/-]+)`, 'POST admin/marketing/campaigns/$1'],
  [`DELETE admin/agent/market/(\\w+)/${ID}`, 'POST admin/market/$1/$2/remove'],
  [String.raw`(GET|POST|PUT) admin/agent/market/([\w/]+)`, '$1 admin/market/$2'],
  ['POST admin/marketing/assets/upload', 'POST admin/marketing/assets'],
  [`POST admin/marketing/drafts/${ID}/save`, 'PUT admin/marketing/drafts/$1'],
  ['POST admin/marketing/campaigns/ads/([^/]+)/pause', 'POST admin/marketing/ads/$1/pause'],
  [`(GET|PUT) admin/products/${ID}/social-overlay`, '$1 admin/marketing/products/$2/photo-text'],
  [`POST admin/products/${ID}/social-overlay/suggest`, 'POST admin/marketing/products/$1/photo-text/place'],
  [`GET admin/products/${ID}/social-image`, 'GET admin/marketing/products/$1/posted-photo'],
  ['POST auth/step-up', 'POST admin/auth/step-up'],
];
const RULES = RENAMED.map(([today, renamed]) => [new RegExp(`^${today}$`), renamed] as const);

/** Names in the query of a search, everywhere or below one route. */
const QUERY_NAMES: readonly (readonly [RegExp, Readonly<Record<string, string>>])[] = [
  [/^/, { per_page: 'perPage', subtotal: 'subtotalVnd' }],
  [/\/admin\/coupons$/, { q: 'search' }],
  [
    /\/products$/,
    {
      brand: 'brandName',
      condition: 'conditionType',
      inStock: 'isInStock',
      maxPrice: 'maxListPriceVnd',
      minPrice: 'minListPriceVnd',
    },
  ],
];

const newServerQuery = (query: string, route: string): string => {
  const names = Object.fromEntries(
    QUERY_NAMES.flatMap(([asked, known]) => (asked.test(route) ? Object.entries(known) : [])),
  );
  return query.replaceAll(/(?<=^|&)\w+(?==)/g, (name) => names[name] ?? name);
};

/** Records that the path of the new server names besides the one in today's path. */
interface INamedInPath {
  readonly orderId?: number | undefined;
  readonly couponCode?: string | undefined;
}
/** Where the new server answers a request of today's shop. */
export const newServerRoute = (
  method: Method,
  path: string,
  { orderId = NO_RECORD, couponCode = String(NO_RECORD) }: INamedInPath = {},
): { method: Method; path: string } => {
  if (CALLED_BY_OTHERS.test(path)) return { method, path };
  const [route, query] = path.split('?') as [string, string?];
  const today = `${method} ${route.replace(/^\/api\//, '')}`;
  const renamed = RULES.reduce((name, [pattern, replacement]) => name.replace(pattern, replacement), today);
  const named = renamed.replace('{order}', String(orderId)).replace('{code}', couponCode);
  const [newMethod, below] = named.split(' ') as [Method, string];
  return {
    method: newMethod,
    path: `/api/v1/${below}${query === undefined ? '' : `?${newServerQuery(query, route)}`}`,
  };
};
