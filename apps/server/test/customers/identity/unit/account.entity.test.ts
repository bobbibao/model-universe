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
