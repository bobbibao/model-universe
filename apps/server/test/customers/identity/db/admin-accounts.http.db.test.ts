import { QueryTypes } from 'sequelize';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { IdentityFacade } from '#modules/customers/identity/index.js';
import type { AccountRole } from '#modules/customers/identity/domain/accounts/account.entity.js';
import { OrderPurchaseSource } from '#modules/sales/orders/application/services/order.purchase-source.js';
import { FakePurchaseSource } from '#test/fakes/fake-purchase-source.js';
import { createIdentityTestbed, type IUserFacts } from '#test/fakes/identity-testbed.js';

const OWNER_EMAIL = 'owner@example.com';
const USERS = '/api/v1/admin/users';
const ACCESS = '/api/v1/admin/commerce/access';

interface IPageBody {
  readonly items: { readonly id: number; readonly email: string }[];
  readonly total: number;
}

let testbed: Awaited<ReturnType<typeof createIdentityTestbed>>;
let owner: { id: number; email: string; cookie: string };
let admin: typeof owner;
const purchases = new FakePurchaseSource();

const signedIn = async (facts: IUserFacts) => {
  const user = await testbed.addUser(facts);
  return { ...user, cookie: await testbed.openSession(user.id, 'admin') };
};
const get = (path: string, cookie = admin.cookie) => testbed.http().get(path).set('Cookie', cookie);
const list = async (query: string) => {
  const response = await get(`${USERS}?${query}`);
  expect(response.status).toBe(200);
  return response.body as IPageBody;
};
const change = (id: number | string, field: 'role' | 'status', body: object, cookie = admin.cookie) =>
  testbed.http().put(`${USERS}/${id}/${field}`).set('Cookie', cookie).send(body);
const assign = (id: number | string, body: object, cookie = owner.cookie) =>
  testbed.http().post(`${ACCESS}/${id}`).set('Cookie', cookie).send(body);
const stored = async (id: number) => {
  const [row] = await testbed.sequelize.query<{
    role: AccountRole;
    is_active: boolean;
    commerce_scopes: string[];
    session_version: number;
  }>('SELECT role, is_active, commerce_scopes, session_version FROM identity."user" WHERE id = :id', {
    type: QueryTypes.SELECT,
    replacements: { id },
  });
  return row!;
};
const history = (id: number) =>
  testbed.sequelize.query<{
    version: number;
    settings: { scopes: string[]; previousScopes: string[] };
    approved_by_user_id: number;
    reason: string;
  }>(
    `SELECT version, settings, approved_by_user_id, reason FROM policies.commerce_policy
     WHERE name = :name ORDER BY version`,
    { type: QueryTypes.SELECT, replacements: { name: `staff_access:${id}` } },
  );

beforeAll(async () => {
  vi.stubEnv('ADMIN_EMAIL', OWNER_EMAIL);
  testbed = await createIdentityTestbed([], (builder) =>
    builder.overrideProvider(OrderPurchaseSource).useValue(purchases),
  );
  owner = await signedIn({ role: 'ADMIN', email: OWNER_EMAIL });
  admin = await signedIn({ role: 'ADMIN', scopes: ['finance', 'compliance'] });
});
afterAll(async () => {
  await testbed.app.close();
  vi.unstubAllEnvs();
});

describe('who may', () => {
  it.each<[string, () => Promise<string>, number, number]>([
    ['a guest', () => Promise.resolve(''), 401, 401],
    ['a customer', async () => testbed.openSession((await testbed.addUser()).id, 'shop'), 403, 403],
    ['an admin at the shop', () => testbed.openSession(admin.id, 'shop'), 403, 403],
    ['staff', async () => (await signedIn({ role: 'STAFF' })).cookie, 403, 403],
    ['an admin with every scope', () => Promise.resolve(admin.cookie), 200, 403],
    ['the owner', () => Promise.resolve(owner.cookie), 200, 200],
  ])('%s', async (_, signIn, work, scopes) => {
    const cookie = await signIn();
    const target = await testbed.addUser({ role: 'ADMIN' });
    for (const path of [USERS, `${USERS}/stats`, ACCESS]) expect((await get(path, cookie)).status).toBe(work);
    expect((await change(target.id, 'status', { isActive: true }, cookie)).status).toBe(work);
    expect((await assign(target.id, { scopes: ['finance'], reason: 'Kế toán' }, cookie)).status).toBe(scopes);
    expect((await change(target.id, 'role', { role: 'STAFF' }, cookie)).status).toBe(work);
  });
});

describe('the list of accounts', () => {
  const people: { id: number; email: string }[] = [];
  let before: { total: number; new30Days: number; purchased: number; repeat: number };

  beforeAll(async () => {
    before = (await get(`${USERS}/stats`)).body as typeof before;
    for (let index = 0; index < 4; index++) {
      people.push(
        await testbed.addUser({ email: `people-${index}@list.example`, role: index === 3 ? 'ADMIN' : 'USER' }),
      );
    }
    const [old, , locked, buyingAdmin] = people;
    await testbed.updateUser(
      old!.id,
      `created_at = now() - interval '40 days', first_name = 'Thảo Trangxq',
      last_name = 'Tăng', phone = '0911222333'`,
    );
    await testbed.updateUser(locked!.id, 'is_active = false');
    const lastDeliveredAt = new Date('2026-12-01T03:00:00Z');
    purchases.purchases.push(
      { userId: old!.id, completedOrders: 2, lastDeliveredAt },
      { userId: locked!.id, completedOrders: 1, lastDeliveredAt },
      { userId: buyingAdmin!.id, completedOrders: 5, lastDeliveredAt },
    );
  });
  const emails = async (query: string) => (await list(query)).items.map(({ email }) => email.split('@')[0]);

  it.each(['Tăng Thảo Trangxq', 'tang thao trangxq', 'THAO TRANGXQ', 'Thảo Trangxq Tăng', '0911 222 333', '0911.222'])(
    'finds a person as staff type it: %s',
    async (typed) => {
      expect(await emails(`q=${encodeURIComponent(typed)}`)).toEqual(['people-0']);
    },
  );

  it('does not find words in another order, or everybody for a wildcard', async () => {
    for (const typed of ['Trangxq Thảo', '%', '_']) {
      expect((await list(`q=${encodeURIComponent(typed)}`)).total).toBe(0);
    }
  });

  it('filters by role, status and segment, and names the purchases', async () => {
    const q = 'q=list.example';
    expect((await list(`${q}&role=USER&role=ADMIN`)).total).toBe(4);
    expect(await emails(`${q}&role=USER&status=active`)).toEqual(['people-0', 'people-1']);
    expect(await emails(`${q}&status=blocked`)).toEqual(['people-2']);
    expect((await list(`${q}&status=active&status=blocked`)).total).toBe(4);
    expect(await emails(`${q}&segment=new&role=ADMIN`)).toEqual(['people-1', 'people-2']);
    expect(await emails(`${q}&segment=purchased`)).toEqual(['people-0', 'people-2']);
    expect((await list(`${q}&segment=repeat`)).items).toMatchObject([
      { email: 'people-0@list.example', completedOrders: 2, lastDeliveredAt: '2026-12-01T03:00:00.000Z' },
    ]);
    expect((await list('q=people-1')).items).toMatchObject([{ completedOrders: 0, lastDeliveredAt: null }]);
  });

  it('pages through equal names without losing or repeating anyone, and shows no secret', async () => {
    const query = 'q=list.example&sort=lastName&direction=desc&perPage=1';
    const pages = await Promise.all([1, 2, 3, 4, 5].map((page) => list(`${query}&page=${page}`)));
    expect(pages[0]).toMatchObject({ page: 1, perPage: 1, total: 4 });
    expect(pages.flatMap(({ items }) => items.map(({ email }) => email.split('@')[0]))).toEqual([
      'people-0',
      'people-3',
      'people-2',
      'people-1',
    ]);
    expect(JSON.stringify(pages)).not.toMatch(/password|sessionVersion|googleSubject/i);
  });

  it('refuses a filter it does not know', async () => {
    for (const query of ['role=OWNER', 'status=x', 'segment=vip', 'sort=phone', 'perPage=101', 'page=0']) {
      expect((await get(`${USERS}?${query}`)).status).toBe(400);
    }
  });

  it('counts customers only', async () => {
    expect((await get(`${USERS}/stats`)).body).toEqual({
      total: before.total + 3,
      new30Days: before.new30Days + 2,
      purchased: before.purchased + 2,
      repeat: before.repeat + 1,
    });
  });
});

describe('the role', () => {
  it('resets the scopes and signs the account out everywhere, once', async () => {
    const { id, cookie } = await signedIn({ role: 'ADMIN', scopes: ['finance'] });
    const responses = await Promise.all([change(id, 'role', { role: 'STAFF' }), change(id, 'role', { role: 'STAFF' })]);
    for (const response of responses) {
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ user: { id, role: 'STAFF', commerceScopes: [] } });
    }
    expect((await get(USERS, cookie)).status).toBe(401);
    expect(await stored(id)).toMatchObject({ role: 'STAFF', commerce_scopes: [], session_version: 1 });
    const entries = await testbed.sequelize.query(
      `SELECT actor_user_id, diff FROM audit.audit_event
       WHERE action = 'identity.change_role' AND entity_id = :id`,
      { type: QueryTypes.SELECT, replacements: { id: String(id) } },
    );
    expect(entries).toEqual([
      { actor_user_id: admin.id, diff: { role: 'STAFF', previousRole: 'ADMIN', previousScopes: ['finance'] } },
    ]);
  });

  it('is not changed for oneself, an unknown account or to an unknown role', async () => {
    const own = await change(admin.id, 'role', { role: 'USER' });
    expect(own.status).toBe(400);
    expect(own.body).toMatchObject({ reason: 'OWN_ACCOUNT' });
    expect((await change(999_999, 'role', { role: 'USER' })).status).toBe(404);
    expect((await change('x', 'role', { role: 'USER' })).status).toBe(400);
    expect((await change(owner.id, 'role', { role: 'OWNER' })).status).toBe(400);
  });
});

describe('the status', () => {
  it('locks at once and keeps the sessions for the unlock', async () => {
    const { id } = await testbed.addUser();
    const cookie = await testbed.openSession(id, 'shop');
    const save = () => testbed.http().put('/api/v1/users/me').set('Cookie', cookie).send({ firstName: 'Lan' });
    for (let time = 0; time < 2; time++) {
      expect((await change(id, 'status', { isActive: false })).body).toMatchObject({ user: { isActive: false } });
    }
    expect((await save()).status).toBe(401);
    expect((await change(id, 'status', { isActive: true })).status).toBe(200);
    expect((await save()).status).toBe(200);
    expect(await stored(id)).toMatchObject({ is_active: true, session_version: 0 });
  });

  it('is not changed for oneself or an unknown account', async () => {
    expect((await change(admin.id, 'status', { isActive: false })).body).toMatchObject({ reason: 'OWN_ACCOUNT' });
    expect((await change(999_999, 'status', { isActive: false })).status).toBe(404);
    expect((await change(owner.id, 'status', { isActive: 'false' })).status).toBe(400);
  });
});

describe('the account of the owner', () => {
  it('is taken from them by no admin, whatever scopes they have', async () => {
    const before = await stored(owner.id);
    for (const [field, body] of [
      ['role', { role: 'USER' }],
      ['role', { role: 'STAFF' }],
      ['status', { isActive: false }],
    ] as const) {
      const refused = await change(owner.id, field, body);
      expect(refused.status).toBe(403);
      expect(refused.body).toMatchObject({ reason: 'OWNER_REQUIRED' });
    }
    expect(await stored(owner.id)).toEqual(before);
    expect((await get(USERS, owner.cookie)).status).toBe(200);
    expect((await change(owner.id, 'status', { isActive: false }, owner.cookie)).body).toMatchObject({
      reason: 'OWN_ACCOUNT',
    });
  });
});

describe('the scopes', () => {
  it('shows the admins, and who may assign', async () => {
    const asOwner = await get(`${ACCESS}?perPage=1`, owner.cookie);
    expect(asOwner.body).toMatchObject({ canAssign: true, page: 1, perPage: 1 });
    expect((asOwner.body as IPageBody).items).toEqual([
      {
        id: owner.id,
        email: OWNER_EMAIL,
        firstName: 'Mới',
        lastName: 'Người',
        role: 'ADMIN',
        commerceScopes: [],
        isActive: true,
      },
    ]);
    expect((await get(ACCESS)).body).toMatchObject({ canAssign: false });
  });

  it('are assigned by the owner with a reason, and every change is kept', async () => {
    const { id } = await testbed.addUser({ role: 'ADMIN' });
    const first = await assign(id, { scopes: ['compliance', 'finance', 'finance'], reason: ' Người duyệt thứ hai ' });
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ user: { id, commerceScopes: ['finance', 'compliance'] } });
    await assign(id, { scopes: ['finance', 'compliance'], reason: 'Gửi lại' });
    await assign(id, { scopes: [], reason: 'Nghỉ việc' });
    expect(await history(id)).toEqual([
      {
        version: 1,
        settings: { scopes: ['finance', 'compliance'], previousScopes: [] },
        approved_by_user_id: owner.id,
        reason: 'Người duyệt thứ hai',
      },
      {
        version: 2,
        settings: { scopes: [], previousScopes: ['finance', 'compliance'] },
        approved_by_user_id: owner.id,
        reason: 'Nghỉ việc',
      },
    ]);
  });

  it('refuses another admin, a scope of another role, and a request without a reason', async () => {
    const { id } = await testbed.addUser({ role: 'ADMIN' });
    const asAdmin = await assign(id, { scopes: ['finance'], reason: 'x', isOwner: true }, admin.cookie);
    expect(asAdmin.status).toBe(403);
    expect(asAdmin.body).toMatchObject({ reason: 'OWNER_REQUIRED' });
    const staff = await testbed.addUser({ role: 'STAFF' });
    const onStaff = await assign(staff.id, { scopes: ['finance'], reason: 'x' });
    expect(onStaff.status).toBe(400);
    expect(onStaff.body).toMatchObject({ reason: 'SCOPE_OF_ANOTHER_ROLE' });
    expect((await assign(999_999, { scopes: [], reason: 'x' })).status).toBe(404);
    for (const wrong of [{ scopes: ['finance'], reason: ' ' }, { scopes: ['owner'], reason: 'x' }, { reason: 'x' }]) {
      expect((await assign(id, wrong)).status).toBe(400);
    }
    expect([await history(id), (await stored(id)).commerce_scopes]).toEqual([[], []]);
  });

  it('stay as they were when the history cannot be written', async () => {
    const { id } = await testbed.addUser({ role: 'ADMIN' });
    await testbed.sequelize.query(
      `ALTER TABLE policies.commerce_policy ADD CONSTRAINT no_history CHECK (name <> 'staff_access:${id}')`,
    );
    expect((await assign(id, { scopes: ['finance'], reason: 'x' })).status).toBe(500);
    expect((await stored(id)).commerce_scopes).toEqual([]);
    await testbed.sequelize.query('ALTER TABLE policies.commerce_policy DROP CONSTRAINT no_history');
  });
});

describe('two admins at the same moment', () => {
  it('lose no change and number the history without a gap', async () => {
    const { id } = await testbed.addUser({ role: 'ADMIN' });
    const sets = [['finance'], ['compliance'], ['finance', 'compliance'], []];
    const work = Array.from({ length: 12 }, (_, index) =>
      assign(id, { scopes: sets[index % 4], reason: `Lần ${index}` }),
    );
    const responses = await Promise.all([...work, change(id, 'status', { isActive: false })]);
    expect(responses.map(({ status }) => status)).toEqual(Array(13).fill(200));

    const entries = await history(id);
    expect(entries.map(({ version }) => version)).toEqual(entries.map((_, index) => index + 1));
    entries.forEach(({ settings }, index) => {
      expect(settings.previousScopes).toEqual(entries[index - 1]?.settings.scopes ?? []);
    });
    expect(await stored(id)).toMatchObject({
      is_active: false,
      commerce_scopes: entries.at(-1)!.settings.scopes,
    });
  });

  it('never leave scopes on an account that is no admin any more', async () => {
    for (let round = 0; round < 5; round++) {
      const { id } = await testbed.addUser({ role: 'ADMIN' });
      const [scopes, role] = await Promise.all([
        assign(id, { scopes: ['finance'], reason: 'x' }),
        change(id, 'role', { role: 'STAFF' }),
      ]);
      expect(role.status).toBe(200);
      expect([200, 400]).toContain(scopes.status);
      expect(await stored(id)).toMatchObject({ role: 'STAFF', commerce_scopes: [], session_version: 1 });
    }
  });
});

it('tells other modules the names of people', async () => {
  const named = await testbed.addUser({ email: 'named@names.example' });
  const nameless = await testbed.addUser({ email: 'nameless@names.example' });
  await testbed.updateUser(named.id, `first_name = 'An', last_name = 'Nguyễn'`);
  await testbed.updateUser(nameless.id, `first_name = '', last_name = ''`);
  const facade = testbed.app.get(IdentityFacade);
  expect(await facade.namesOf([named.id, nameless.id, named.id, 999_999])).toEqual(
    new Map([
      [named.id, 'Nguyễn An'],
      [nameless.id, 'nameless@names.example'],
    ]),
  );
  expect(await facade.namesOf([])).toEqual(new Map());
});
