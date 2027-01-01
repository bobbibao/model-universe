import { expect, it, vi } from 'vitest';
import type { IAccountDirectory } from '#modules/customers/identity/application/accounts/account-directory.interface.js';
import { GetAccountStatsHandler } from '#modules/customers/identity/application/accounts/queries/get-account-stats/get-account-stats.handler.js';
import { ListAccountsHandler } from '#modules/customers/identity/application/accounts/queries/list-accounts/list-accounts.handler.js';
import { ListAccountsQuery } from '#modules/customers/identity/application/accounts/queries/list-accounts/list-accounts.query.js';
import { PurchaseRegistry } from '#modules/customers/identity/application/accounts/purchase.registry.js';
import { FakePurchaseSource } from '#test/fakes/fake-purchase-source.js';

const page = { sort: 'id', direction: 'asc', page: 1, perPage: 10 } as const;

const setUp = (buyers: number) => {
  const source = new FakePurchaseSource();
  for (let userId = 1; userId <= buyers; userId++) {
    source.purchases.push({ userId, completedOrders: userId % 2 === 0 ? 2 : 1, lastDeliveredAt: null });
  }
  const purchases = new PurchaseRegistry();
  purchases.register(source);
  const directory = {
    search: vi.fn<IAccountDirectory['search']>(() => Promise.resolve({ items: [], page: 1, perPage: 10, total: 0 })),
    count: vi.fn<IAccountDirectory['count']>(({ ids }) => Promise.resolve(ids?.length ?? 0)),
    listAdminEmails: vi.fn(),
    findEmail: vi.fn(),
    findSignUpCode: vi.fn(),
    listIdsByEmail: vi.fn(),
    publicAuthorsOf: vi.fn(),
    contactsOf: vi.fn<IAccountDirectory['contactsOf']>(() => Promise.resolve(new Map())),
    isGoogleLinked: vi.fn(),
    findSessionVersion: vi.fn(),
    namesOf: vi.fn<IAccountDirectory['namesOf']>(() => Promise.resolve(new Map())),
  };
  return { source, purchases, directory };
};

it('reads the buyers in batches and passes on every one', async () => {
  const { source, purchases, directory } = setUp(2500);
  const listBuyers = vi.spyOn(source, 'listBuyers');
  await new ListAccountsHandler(directory, purchases).execute(new ListAccountsQuery({}, page, 'purchased'));
  expect(listBuyers).toHaveBeenCalledTimes(3);
  expect(directory.search.mock.lastCall?.[0]).toEqual({
    roles: ['USER'],
    ids: source.purchases.map(({ userId }) => userId),
  });
});

it('refuses a list of too many buyers instead of leaving some out; the figures still count them', async () => {
  const { purchases, directory } = setUp(20_001);
  await expect(
    new ListAccountsHandler(directory, purchases).execute(new ListAccountsQuery({}, page, 'purchased')),
  ).rejects.toMatchObject({ code: 'unavailable', reason: 'SEGMENT_TOO_LARGE' });
  expect(directory.search).not.toHaveBeenCalled();
  expect(await new GetAccountStatsHandler(directory, purchases).execute()).toMatchObject({
    purchased: 20_001,
    repeat: 10_000,
  });
  for (const [{ ids = [] }] of directory.count.mock.calls) expect(ids.length).toBeLessThanOrEqual(1000);
});

it('takes one source of purchases', () => {
  const { purchases, source } = setUp(0);
  expect(() => {
    purchases.register(source);
  }).toThrow('already registered');
});

it('gives no figures and refuses the segments of buyers while no module knows the purchases', async () => {
  const { directory } = setUp(0);
  const nobody = new PurchaseRegistry();
  expect(await nobody.find([1])).toBeNull();
  expect(await new GetAccountStatsHandler(directory, nobody).execute()).toMatchObject({
    purchased: null,
    repeat: null,
  });
  const list = (segment: 'purchased' | 'repeat' | 'new') =>
    new ListAccountsHandler(directory, nobody).execute(new ListAccountsQuery({}, page, segment));
  for (const segment of ['purchased', 'repeat'] as const)
    await expect(list(segment)).rejects.toMatchObject({ code: 'unavailable', reason: 'PURCHASES_UNAVAILABLE' });
  expect((await list('new')).total).toBe(0);
});
