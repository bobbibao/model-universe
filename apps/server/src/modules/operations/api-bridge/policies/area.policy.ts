import type { Permission } from '#platform/auth/permissions.js';
import type { ConnectionArea } from '../../connections/index.js';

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
