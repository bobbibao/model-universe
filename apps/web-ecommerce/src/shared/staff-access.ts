// The staff role (owner request 2026-12-02): a shop employee who handles orders and adds products, with the admin
// approving what goes on sale. One table here decides what STAFF may open and call; the admin (ADMIN) keeps
// everything else: money (refunds, prepayments, COD receipts, finance), prices and approvals, cancellations,
// customers' accounts, marketing, the agent, policies and settings.
//
// What staff do:
//   - orders: see every order, confirm orders (the waybill follows), pack, create waybills and print labels, record
//     an in-person handover or a meeting, track parcels, move an order on (never cancel it), make a counter sale;
//   - products: see the catalogue, its conditions and stock; add a product or a condition option, which waits in
//     review until an admin publishes it; edit a product still in review; upload photos;
//   - see returns, holds, customer messages (and mark them handled), stock receipts and price alerts.

export type StaffRule = { methods: string[]; path: RegExp };

const READ = ['GET', 'HEAD'];

// API paths below /api.
export const STAFF_API_RULES: StaffRule[] = [
  { methods: READ, path: /^\/admin\/orders(\/.*)?$/ },
  { methods: ['POST'], path: /^\/admin\/orders\/(confirm|direct-sale)$/ },
  { methods: ['PUT'], path: /^\/admin\/orders\/\d+\/status$/ },
  {
    methods: ['POST'],
    path: /^\/admin\/orders\/\d+\/(shipments|shipments\/quote|package-plan|meeting\/confirm|meeting\/not-held|handover|tracking)$/,
  },
  { methods: READ, path: /^\/admin\/products(\/.*)?$/ },
  { methods: ['POST'], path: /^\/admin\/products(\/\d+\/conditions)?$/ },
  { methods: ['PUT'], path: /^\/admin\/products\/\d+$/ },
  { methods: ['POST'], path: /^\/admin\/uploads\/images$/ },
  {
    methods: READ,
    path: /^\/admin\/(categories|product-conditions|product-condition-tree|suppliers|returns|reservations|contacts|stock-imports)(\/.*)?$/,
  },
  { methods: ['PUT'], path: /^\/admin\/contacts\/\d+\/status$/ },
  { methods: READ, path: /^\/admin\/pricing\/alerts$/ },
  // The admin's live order alerts (new orders, waiting for confirmation, cancellation requests).
  { methods: READ, path: /^\/admin\/live-alerts$/ },
  { methods: READ, path: /^\/admin\/shipping\/(print-queue|print-batches)(\/.*)?$/ },
  { methods: ['POST'], path: /^\/admin\/shipping\/print-batches$/ },
];

export const staffMayCall = (method: string, path: string) =>
  STAFF_API_RULES.some((rule) => rule.methods.includes(method.toUpperCase()) && rule.path.test(path));

// Admin pages (without the locale) staff may open; everything else sends them to the orders.
const STAFF_PAGES = [
  '/admin/dashboard',
  '/admin/orders',
  '/admin/products',
  '/admin/stock',
  '/admin/returns',
  '/admin/reservations',
  '/admin/contacts',
  '/admin/shipping/print',
];
const STAFF_PAGES_EXCLUDED = ['/admin/products/report', '/admin/products/conditions'];
const under = (path: string, page: string) => path === page || path.startsWith(`${page}/`);

export const staffMayOpen = (path: string) =>
  STAFF_PAGES.some((page) => under(path, page)) && !STAFF_PAGES_EXCLUDED.some((page) => under(path, page));

export const STAFF_HOME = '/admin/orders';

// The roles that may enter the admin at all.
export const isBackOffice = (role: string | undefined | null) => role === 'ADMIN' || role === 'STAFF';
