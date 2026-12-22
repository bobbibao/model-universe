import type { UserRole } from './actor.interface.js';

export type Permission = 'payments:read' | 'payments:record';

/** ADMIN may do everything. STAFF never handle money (owner rule 2026-12-02, today's `staff-access.ts`). */
const STAFF_PERMISSIONS: ReadonlySet<Permission> = new Set<Permission>(['payments:read']);

export const hasPermission = (role: UserRole, permission: Permission): boolean =>
  role === 'ADMIN' || (role === 'STAFF' && STAFF_PERMISSIONS.has(permission));
