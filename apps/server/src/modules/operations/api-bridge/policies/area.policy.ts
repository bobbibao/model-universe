import type { Permission } from '#platform/auth/permissions.js';
import type { Audience, ConnectionArea } from '../../connections/index.js';

/** Which right of a connection an operation needs, by the permission it asks of the person. */
const AREAS: Readonly<Record<Permission, ConnectionArea>> = {
  'products:read': 'products',
  'products:draft': 'products',
  'products:manage': 'products',
  'products:verify-ownership': 'products',
  'parts:read': 'products',
  'parts:draft': 'products',
  'parts:stock': 'products',
  'parts:read-costs': 'products',
  'parts:count': 'products',
  'parts:manage': 'products',
  'inventory:read': 'products',
  'inventory:manage': 'products',
  'pricing:read-alerts': 'products',
  'pricing:manage': 'products',

  'orders:read': 'orders',
  'orders:process': 'orders',
  'orders:cancel': 'orders',
  'payments:read': 'orders',
  'shipping:read': 'orders',
  'shipping:process': 'orders',
  'shipping:manage': 'orders',
  'returns:read': 'orders',
  'returns:manage': 'orders',

  'payments:record': 'money',
  'refunds:manage': 'money',
  'refunds:confirm': 'money',
  'finance:manage': 'money',
  'capital:manage': 'money',
  'reports:read': 'money',

  'trade-in:manage': 'trade',
  'trade-in:finance': 'trade',
  'trade-in:compliance': 'trade',
  'reservations:read': 'trade',
  'reservations:manage': 'trade',
  'reservations:finance': 'trade',
  'reservations:compliance': 'trade',
  'marketplace:manage': 'trade',

  'gifts:manage': 'promotion',
  'loyalty:manage': 'promotion',
  'marketing:manage': 'promotion',
  'market:read': 'promotion',
  'market:manage': 'promotion',

  'agent:read': 'ai',
  'agent:work': 'ai',
  'agent:manage': 'ai',

  'accounts:read': 'shop',
  'accounts:manage': 'shop',
  'accounts:assign-scopes': 'shop',
  'accounts:reset-second-factor': 'shop',
  'contacts:read': 'shop',
  'contacts:handle': 'shop',
  'notifications:read': 'shop',
  'notifications:manage': 'shop',
  'policies:manage': 'shop',
  'audit:read': 'shop',
  'audit:manage': 'shop',
  'connections:manage': 'shop',
  'connections:switch': 'shop',
};

/** The same for customers, whose routes ask only for a sign-in: by the first word of the path below `/api/v1`. */
const OWN_AREAS: Readonly<Record<string, ConnectionArea>> = {
  cart: 'my-orders',
  checkout: 'my-orders',
  orders: 'my-orders',
  reservations: 'my-orders',
  returns: 'my-orders',
  reviews: 'my-orders',

  coupons: 'my-points',
  loyalty: 'my-points',
  promotions: 'my-points',
  vouchers: 'my-points',

  buyback: 'my-trade',
  partners: 'my-trade',
  pawn: 'my-trade',
  valuation: 'my-trade',

  addresses: 'my-account',
  assistant: 'my-account',
  files: 'my-account',
  notifications: 'my-account',
  recommendations: 'my-account',
  restocks: 'my-account',
  users: 'my-account',
  wishlist: 'my-account',
};
/** `undefined`: nobody decided yet, so no application does it. */
export const ownAreaOf = (path: string): ConnectionArea | undefined => OWN_AREAS[path.split('/')[3] ?? ''];

export const areaOf = (permission: Permission): ConnectionArea => AREAS[permission];

type AdminArea = Exclude<ConnectionArea, `my-${string}`>;
export type ToolWork = 'change' | 'confirm' | 'read';

interface IAreaTools {
  /** How the names of its tools end. */
  readonly name: string;
  /** For people, on the page of the application where they choose what it may do. */
  readonly label: string;
  /** Has work that is done at once, and whether some of that asks a carrier, payOS or Meta or shows on the site. */
  readonly atOnce: 'inside' | 'outside' | null;
}

/** An application shows its person one line for each tool, so what admins open area by area has tools area by area. */
export const AREA_TOOLS: Readonly<Record<AdminArea, IAreaTools>> = {
  products: { name: 'products', label: 'products, stock and prices', atOnce: 'outside' },
  orders: { name: 'orders', label: 'orders, shipping and returns', atOnce: 'outside' },
  money: { name: 'money', label: 'money, refunds and reports', atOnce: 'outside' },
  trade: { name: 'trade', label: 'trade-in, pawn, reservations and partners', atOnce: null },
  promotion: { name: 'promotions', label: 'promotions, ads and the market', atOnce: 'outside' },
  ai: { name: 'assistant', label: 'the AI assistant of the shop', atOnce: 'inside' },
  shop: { name: 'accounts', label: 'accounts, contacts, notices and the audit log', atOnce: 'inside' },
};

/** The tools of customers, who have few areas and little in each. */
const WHOLE_SHOP: Readonly<Record<ToolWork, string>> = {
  change: 'change_shop',
  confirm: 'confirm_change',
  read: 'read_shop',
};
/** Admins had them too, before there was one for each area. */
export const RETIRED_ADMIN_TOOLS: ReadonlySet<string> = new Set(Object.values(WHOLE_SHOP));

/** The tool that does this work in this area. What everybody may read (`null`) is mostly about products. */
export const areaToolOf = (audience: Audience, area: ConnectionArea | null, work: ToolWork): string =>
  audience === 'shop' ? WHOLE_SHOP[work] : `${work}_${AREA_TOOLS[(area ?? 'products') as AdminArea].name}`;
