import { describe, expect, it } from 'vitest';
import type { IActor } from '#platform/auth/actor.interface.js';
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

describe('the areas of staff', () => {
  const staffMay = (scopes: IActor['scopes'], permission: Permission) =>
    permissionRefusal({ userId: 1, role: 'STAFF', ...(scopes && { scopes }) }, permission) === null;

  it.each([
    ['without any, the shop', undefined, true, false],
    ['only the shop', ['shop'], true, false],
    ['only the AI', ['ai'], false, true],
    ['both', ['shop', 'ai'], true, true],
  ] as const)('%s', (_, scopes, isInShop, isInAi) => {
    expect(staffMay(scopes, 'orders:process')).toBe(isInShop);
    expect(staffMay(scopes, 'agent:read')).toBe(isInAi);
    expect(staffMay(scopes, 'agent:work')).toBe(isInAi);
  });

  it.each([
    ['the shop prepares parts', undefined, ['parts:read', 'parts:draft']],
    ['a collaborator the same, and nothing else', ['collaborator'], ['parts:read', 'parts:draft']],
    ['the warehouse also moves the stock', ['warehouse'], ['parts:read', 'parts:draft', 'parts:stock']],
    [
      'with the costs',
      ['warehouse', 'warehouse-costs'],
      ['parts:read', 'parts:draft', 'parts:stock', 'parts:read-costs'],
    ],
    ['with counting', ['warehouse', 'warehouse-counts'], ['parts:read', 'parts:draft', 'parts:stock', 'parts:count']],
  ] as const)('of loose parts: %s', (_, scopes, allowed) => {
    const all = [
      'parts:read',
      'parts:draft',
      'parts:stock',
      'parts:read-costs',
      'parts:count',
      'parts:manage',
    ] as const;
    expect(all.filter((permission) => staffMay(scopes, permission))).toEqual(allowed);
    expect(staffMay(scopes, 'orders:read')).toBe(scopes === undefined);
  });

  it('never decide for the agent, nor change its settings or the market data', () => {
    for (const permission of ['agent:manage', 'market:manage', 'marketing:manage', 'refunds:manage'] as const)
      expect(staffMay(['shop', 'ai'], permission)).toBe(false);
  });
});
