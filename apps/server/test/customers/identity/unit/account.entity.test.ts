import { expect, it } from 'vitest';
import { Account, type IAccountProps } from '#modules/customers/identity/domain/account.entity.js';

const account = (facts: Partial<IAccountProps>) =>
  Account.restore({ email: 'a@example.com', commerceScopes: [], ...facts } as IAccountProps);

it.each<[string, Partial<IAccountProps>, string | undefined, string[]]>([
  ['the owner has every scope', { role: 'ADMIN' }, 'a@example.com', ['finance', 'compliance']],
  ['another admin has the given ones', { role: 'ADMIN', commerceScopes: ['finance'] }, 'b@example.com', ['finance']],
  ['no owner is configured', { role: 'ADMIN' }, undefined, []],
  ['staff never have one', { role: 'STAFF', commerceScopes: ['finance'] }, 'a@example.com', []],
  ['nor do customers', { role: 'USER' }, 'a@example.com', []],
])('%s', (_, facts, ownerEmail, scopes) => {
  expect(account(facts).grantedScopes(ownerEmail)).toEqual(scopes);
});

it.each<[string, Partial<IAccountProps>, string | undefined, boolean]>([
  ['the admin with the configured address is the owner', { role: 'ADMIN' }, 'a@example.com', true],
  [
    'another admin with every scope is not',
    { role: 'ADMIN', commerceScopes: ['finance', 'compliance'] },
    'b@example.com',
    false,
  ],
  ['nobody is when no owner is configured', { role: 'ADMIN' }, undefined, false],
  ['staff with the address of the owner are not', { role: 'STAFF' }, 'a@example.com', false],
])('%s', (_, facts, ownerEmail, isOwner) => {
  expect(account(facts).isOwner(ownerEmail)).toBe(isOwner);
});
