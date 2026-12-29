import type { Permission } from '#platform/auth/permissions.js';
import type { ConnectionArea } from '../../connections/index.js';

/** Which right of a connection an operation needs, by the permission it asks of the person. */
const AREAS: Readonly<Record<Permission, ConnectionArea>> = {
  'products:read': 'products',
  'products:draft': 'products',
  'products:manage': 'products',
  'products:verify-ownership': 'products',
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

export const areaOf = (permission: Permission): ConnectionArea => AREAS[permission];
