import { expect, it } from 'vitest';
import { type Permission, permissionRefusal } from '#platform/auth/permissions.js';

const refusalFor = (role: 'USER' | 'STAFF' | 'ADMIN', permission: Permission) =>
  permissionRefusal({ userId: 1, role }, permission);

it.each<Permission>(['orders:process', 'shipping:process', 'payments:read', 'products:draft', 'contacts:handle'])(
  'lets staff and admins do their daily work: %s',
  (permission) => {
    expect(refusalFor('STAFF', permission)).toBeNull();
    expect(refusalFor('ADMIN', permission)).toBeNull();
    expect(refusalFor('USER', permission)).toMatchObject({ code: 'forbidden' });
  },
);

it.each<Permission>(['payments:record', 'refunds:manage', 'accounts:read', 'accounts:manage'])(
  'keeps money and accounts from staff: %s',
  (permission) => {
    expect(refusalFor('STAFF', permission)).toMatchObject({ code: 'forbidden' });
  },
);
