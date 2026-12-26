import { expect, it } from 'vitest';
import { Account, type IAccountProps } from '#modules/customers/identity/domain/accounts/account.entity.js';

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

const reasonOf = (work: () => unknown): unknown => {
  try {
    work();
  } catch (error) {
    return (error as { reason?: string }).reason;
  }
  return undefined;
};

it('changes only the given fields of the profile, and needs one', () => {
  const customer = account({ firstName: 'Mới', lastName: 'Người', phone: null, address: 'Huế' });
  customer.changeProfile({ firstName: 'Lan' });
  expect(customer.props).toMatchObject({ firstName: 'Lan', lastName: 'Người', phone: null, address: 'Huế' });
  expect(customer.isProfileComplete).toBe(false);
  customer.changeProfile({ phone: '0933000111' });
  expect(customer.isProfileComplete).toBe(true);
  expect(
    reasonOf(() => {
      customer.changeProfile({});
    }),
  ).toBe('NOTHING_TO_CHANGE');
});

it('fills only what a customer left empty', () => {
  const customer = account({ role: 'USER', phone: ' ', address: 'Huế' });
  expect(customer.fillContact({ phone: '0933000111', address: 'Hà Nội' })).toEqual(['phone']);
  expect(customer.props).toMatchObject({ phone: '0933000111', address: 'Huế' });
  expect(customer.fillContact({ phone: '0944000222' })).toEqual([]);
  expect(account({ role: 'STAFF', phone: null }).fillContact({ phone: '0933000111' })).toEqual([]);
});

it('loses the scopes with the role, and nobody changes their own account', () => {
  const admin = account({ id: 7, role: 'ADMIN', isActive: true, commerceScopes: ['finance'] });
  expect(reasonOf(() => admin.changeRole('USER', 7))).toBe('OWN_ACCOUNT');
  expect(
    reasonOf(() => {
      admin.changeStatus(false, 7);
    }),
  ).toBe('OWN_ACCOUNT');
  expect(admin.changeRole('ADMIN', 1)).toBe(false);
  expect(admin.props.commerceScopes).toEqual(['finance']);
  expect(admin.changeRole('STAFF', 1)).toBe(true);
  expect(admin.props).toMatchObject({ role: 'STAFF', commerceScopes: [], isActive: true });
});

it('gives the scopes of an admin, each once', () => {
  const admin = account({ role: 'ADMIN' });
  expect(admin.assignScopes(['compliance', 'finance', 'finance'])).toBe(true);
  expect(admin.props.commerceScopes).toEqual(['finance', 'compliance']);
  expect(admin.assignScopes(['compliance', 'finance'])).toBe(false);
  expect(admin.assignScopes([])).toBe(true);
  expect(reasonOf(() => account({ role: 'STAFF' }).assignScopes(['finance']))).toBe('SCOPE_OF_ANOTHER_ROLE');
});

it('gives areas to staff only', () => {
  const staff = account({ role: 'STAFF' });
  expect(staff.assignScopes(['ai', 'shop'])).toBe(true);
  expect(staff.grantedScopes(undefined)).toEqual(['shop', 'ai']);
  expect(reasonOf(() => account({ role: 'ADMIN' }).assignScopes(['ai']))).toBe('SCOPE_OF_ANOTHER_ROLE');
  expect(reasonOf(() => account({ role: 'USER' }).assignScopes(['shop']))).toBe('NOT_BACK_OFFICE');
});
