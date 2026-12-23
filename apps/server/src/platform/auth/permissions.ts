import { ForbiddenError } from '#common/domain/errors.js';
import type { AdminScope, IActor } from './actor.interface.js';

export type Permission =
  | 'payments:read'
  | 'payments:record'
  | 'refunds:manage'
  | 'refunds:confirm'
  | 'marketplace:manage'
  | 'trade-in:manage'
  | 'trade-in:finance'
  | 'trade-in:compliance';

/** STAFF never handle money (owner rule 2026-12-02, today's `staff-access.ts`). */
const STAFF_PERMISSIONS: ReadonlySet<Permission> = new Set<Permission>(['payments:read']);
/** An admin may do everything else, but these only with a scope the owner gave them. */
const REQUIRED_SCOPES: Partial<Record<Permission, AdminScope>> = {
  'refunds:manage': 'finance',
  'trade-in:finance': 'finance',
  'trade-in:compliance': 'compliance',
};

/** Nobody but the owner, whatever scopes an admin has. */
const OWNER_ONLY: ReadonlySet<Permission> = new Set<Permission>(['refunds:confirm']);

/** Why this person may not do it; `null` when they may. */
export const permissionRefusal = (
  { role, isOwner = false, scopes = [] }: IActor,
  permission: Permission,
): ForbiddenError | null => {
  if (role !== 'ADMIN' && !(role === 'STAFF' && STAFF_PERMISSIONS.has(permission)))
    return new ForbiddenError('You are not permitted to perform this action.');
  if (OWNER_ONLY.has(permission) && !isOwner)
    return new ForbiddenError('Only the owner of the shop may do this.', { reason: 'OWNER_REQUIRED' });
  const scope = REQUIRED_SCOPES[permission];
  if (scope && !scopes.includes(scope))
    return new ForbiddenError(`Requires ${scope} authorization.`, { reason: `${scope.toUpperCase()}_SCOPE_REQUIRED` });
  return null;
};
