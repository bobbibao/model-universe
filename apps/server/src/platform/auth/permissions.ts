import { ForbiddenError } from '#common/domain/errors.js';
import { type AdminScope, type IActor, STAFF_AREAS, type StaffArea } from './actor.interface.js';

/**
 * What staff of the shop may do, today's `staff-access.ts`: they handle orders and prepare products. Money, prices,
 * cancellations, customers' accounts, marketing, the agent, policies and settings are the admin's (owner rules of
 * 2026-12-02).
 */
const STAFF_PERMISSIONS = [
  'orders:read',
  /** Confirm, move on and hand over an order, and make a counter sale; never cancel. */
  'orders:process',
  'shipping:read',
  /** Quotes, waybills, tracking and print batches. */
  'shipping:process',
  'payments:read',
  'products:read',
  /** Add a product or condition and edit it while it waits for an admin, photos included. */
  'products:draft',
  'parts:read',
  /** Prepare a loose part, and correct its photos, texts and models once it is on sale. */
  'parts:draft',
  'inventory:read',
  'pricing:read-alerts',
  'returns:read',
  'reservations:read',
  'contacts:read',
  'contacts:handle',
  'notifications:read',
] as const;

/** What staff in the area of the AI may do: follow its work and do what it asks of people. They never decide for it. */
const AI_STAFF_PERMISSIONS = [
  'agent:read',
  /** Finish a task the agent gave to people. */
  'agent:work',
  'market:read',
] as const;

/** Of loose parts, for whoever the owner lets work with them alone. */
const COLLABORATOR_PERMISSIONS = ['parts:read', 'parts:draft'] as const;
const WAREHOUSE_PERMISSIONS = [
  ...COLLABORATOR_PERMISSIONS,
  /** Units come in and go out. */
  'parts:stock',
] as const;
const WAREHOUSE_COST_PERMISSIONS = ['parts:read', 'parts:read-costs'] as const;
const WAREHOUSE_COUNT_PERMISSIONS = [
  'parts:read',
  /** Set the stock to what was counted. */
  'parts:count',
] as const;

/** Only for an admin. A module adds its own here. */
type AdminPermission =
  | 'accounts:assign-scopes'
  | 'accounts:manage'
  | 'accounts:read'
  | 'accounts:reset-second-factor'
  | 'agent:manage'
  | 'audit:manage'
  | 'audit:read'
  | 'capital:manage'
  | 'connections:manage'
  | 'connections:switch'
  | 'finance:manage'
  | 'gifts:manage'
  | 'inventory:manage'
  | 'loyalty:manage'
  | 'market:manage'
  | 'marketing:manage'
  | 'marketplace:manage'
  | 'notifications:manage'
  | 'orders:cancel'
  | 'parts:manage'
  | 'payments:record'
  | 'policies:manage'
  | 'pricing:manage'
  | 'products:manage'
  | 'products:verify-ownership'
  | 'refunds:confirm'
  | 'refunds:manage'
  | 'shipping:manage'
  | 'reports:read'
  | 'reservations:compliance'
  | 'reservations:finance'
  | 'reservations:manage'
  | 'returns:manage'
  | 'trade-in:compliance'
  | 'trade-in:finance'
  | 'trade-in:manage';

export type Permission =
  | (typeof STAFF_PERMISSIONS)[number]
  | (typeof AI_STAFF_PERMISSIONS)[number]
  | (typeof WAREHOUSE_PERMISSIONS)[number]
  | (typeof WAREHOUSE_COST_PERMISSIONS)[number]
  | (typeof WAREHOUSE_COUNT_PERMISSIONS)[number]
  | AdminPermission;

const STAFF_MAY: Readonly<Record<StaffArea, ReadonlySet<Permission>>> = {
  shop: new Set<Permission>(STAFF_PERMISSIONS),
  ai: new Set<Permission>(AI_STAFF_PERMISSIONS),
  warehouse: new Set<Permission>(WAREHOUSE_PERMISSIONS),
  'warehouse-costs': new Set<Permission>(WAREHOUSE_COST_PERMISSIONS),
  'warehouse-counts': new Set<Permission>(WAREHOUSE_COUNT_PERMISSIONS),
  collaborator: new Set<Permission>(COLLABORATOR_PERMISSIONS),
};
const mayAsStaff = ({ scopes = [] }: IActor, permission: Permission): boolean => {
  const areas = STAFF_AREAS.filter((area) => scopes.includes(area));
  return (areas.length > 0 ? areas : (['shop'] as const)).some((area) => STAFF_MAY[area].has(permission));
};

/** An admin may do everything else, but these only with a scope the owner gave them. */
const REQUIRED_SCOPES: Partial<Record<Permission, AdminScope>> = {
  'refunds:manage': 'finance',
  'reservations:finance': 'finance',
  'reservations:compliance': 'compliance',
  'products:verify-ownership': 'compliance',
  'trade-in:finance': 'finance',
  'trade-in:compliance': 'compliance',
};

/** Nobody but the owner, whatever scopes an admin has. */
const OWNER_ONLY: ReadonlySet<Permission> = new Set<Permission>([
  'refunds:confirm',
  // What the owner put in and takes out, and how the profit is divided.
  'capital:manage',
  'accounts:assign-scopes',
  'accounts:reset-second-factor',
  'connections:switch',
]);

/** Why this person may not do it; `null` when they may. */
export const permissionRefusal = (actor: IActor, permission: Permission): ForbiddenError | null => {
  const { role, isOwner = false, scopes = [] } = actor;
  if (role !== 'ADMIN' && !(role === 'STAFF' && mayAsStaff(actor, permission)))
    return new ForbiddenError('You are not permitted to perform this action.');
  if (OWNER_ONLY.has(permission) && !isOwner)
    return new ForbiddenError('Only the owner of the shop may do this.', { reason: 'OWNER_REQUIRED' });
  const scope = REQUIRED_SCOPES[permission];
  if (scope && !scopes.includes(scope))
    return new ForbiddenError(`Requires ${scope} authorization.`, { reason: `${scope.toUpperCase()}_SCOPE_REQUIRED` });
  return null;
};
