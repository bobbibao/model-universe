import { expect, it } from 'vitest';
import { grantedScopes, type IAccount } from '#modules/customers/identity/domain/account.js';

const account = (facts: Partial<IAccount>) => ({ email: 'a@example.com', commerceScopes: [], ...facts }) as IAccount;

it.each<[string, Partial<IAccount>, string | undefined, string[]]>([
  ['the owner has every scope', { role: 'ADMIN' }, 'a@example.com', ['finance', 'compliance']],
  ['another admin has the given ones', { role: 'ADMIN', commerceScopes: ['finance'] }, 'b@example.com', ['finance']],
  ['no owner is configured', { role: 'ADMIN' }, undefined, []],
  ['staff never have one', { role: 'STAFF', commerceScopes: ['finance'] }, 'a@example.com', []],
  ['nor do customers', { role: 'USER' }, 'a@example.com', []],
])('%s', (_, facts, ownerEmail, scopes) => {
  expect(grantedScopes(account(facts), ownerEmail)).toEqual(scopes);
});
