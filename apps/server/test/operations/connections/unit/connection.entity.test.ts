import { expect, it } from 'vitest';
import { connectionScopesIn } from '#modules/operations/connections/domain/connection-scope.js';
import { Connection, type IConnectionProps } from '#modules/operations/connections/domain/connection.entity.js';

const START = new Date('2026-12-01T00:00:00Z');
const after = (days: number) => new Date(START.getTime() + days * 86_400_000);
const allowed = Connection.allow(
  {
    ...{
      grantId: 'g',
      audience: 'admin',
      userId: 7,
      sessionVersion: 3,
      clientId: 'https://claude.ai/x',
      returnHost: 'claude.ai',
    },
    scopes: ['products:read'],
  },
  START,
);
const connection = (changes: Partial<IConnectionProps> = {}) =>
  Connection.restore({ ...allowed, id: 1, blockedScopes: [], lastUsedAt: null, endedAt: null, ...changes });

it('needs something it may do', () => {
  expect(() => Connection.allow({ ...allowed, scopes: [] }, START)).toThrow(RangeError);
});

it.each([
  ['new', {}, 3, 0, true],
  ['unused for 29 days', {}, 3, 29, true],
  ['unused for 30 days', {}, 3, 30, false],
  ['used on day 80', { lastUsedAt: after(80) }, 3, 89, true],
  ['used on day 80, at its end', { lastUsedAt: after(80) }, 3, 90, false],
  ['ended', { endedAt: after(1) }, 3, 2, false],
  ['of an account with a new password', {}, 4, 1, false],
  ['of somebody who is no admin now', {}, null, 1, false],
] as const)('is open or not: %s', (_, changes, sessionVersion, days, isOpen) => {
  expect(connection(changes).isOpen(sessionVersion, after(days))).toBe(isOpen);
});

it('may do what the person allowed, without what somebody blocked', () => {
  const scopes = ['products:read', 'products:write', 'customers:read'] as const;
  expect(connection({ scopes }).openScopes).toEqual(scopes);
  expect(connection({ scopes, blockedScopes: ['products:write'] }).openScopes).toEqual([
    'products:read',
    'customers:read',
  ]);
});

it('blocks any part of what was allowed and never opens more', () => {
  const scopes = ['products:read', 'products:write', 'customers:read'] as const;
  const known = connection({ scopes, blockedScopes: ['customers:read'] });
  expect(known.blockedBeside(['products:read'])).toEqual(['products:write', 'customers:read']);
  expect(known.blockedBeside([])).toEqual(scopes);
  expect(known.blockedBeside(scopes)).toEqual([]);
  expect(() => known.blockedBeside(['products:read', 'orders:read'])).toThrow(/Nobody allowed this/);
  // To change something without seeing it is no choice of the consent page either.
  expect(() => known.blockedBeside(['products:write'])).toThrow(/sees it too/);
});

it('reads the scopes of its audience', () => {
  expect(connectionScopesIn('openid products:write products:read my-orders:read', 'admin')).toEqual([
    'products:read',
    'products:write',
  ]);
  // Those of the other endpoint are none.
  expect(connectionScopesIn('products:write my-orders:read', 'shop')).toEqual(['my-orders:read']);
  expect(connectionScopesIn('', 'admin')).toEqual([]);
  expect(connectionScopesIn(undefined, 'shop')).toEqual([]);
});
