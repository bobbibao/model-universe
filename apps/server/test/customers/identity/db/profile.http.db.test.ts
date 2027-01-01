import { QueryTypes } from 'sequelize';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import { IdentityFacade, type IOrderContact } from '#modules/customers/identity/index.js';
import { createIdentityTestbed, type IUserFacts } from '#test/fakes/identity-testbed.js';

let testbed: Awaited<ReturnType<typeof createIdentityTestbed>>;
beforeAll(async () => {
  testbed = await createIdentityTestbed();
});
afterAll(() => testbed.app.close());
beforeEach(() => testbed.sequelize.query('TRUNCATE outbox.messages'));

const signedIn = async (facts?: IUserFacts) => {
  const user = await testbed.addUser(facts);
  return { ...user, cookie: await testbed.openSession(user.id, 'shop') };
};
const put = (body: object, cookie = '') => testbed.http().put('/api/v1/users/me').set('Cookie', cookie).send(body);
const checkout = (body: object, cookie = '') =>
  testbed.http().post('/api/v1/users/me/checkout-contact').set('Cookie', cookie).send(body);
const stored = async (id: number) => {
  const [row] = await testbed.sequelize.query<{ first_name: string; phone: string | null; address: string | null }>(
    'SELECT first_name, phone, address FROM identity."user" WHERE id = :id',
    { type: QueryTypes.SELECT, replacements: { id } },
  );
  return row!;
};
const publishedEvents = () =>
  testbed.sequelize.query('SELECT topic, payload FROM outbox.messages ORDER BY seq', { type: QueryTypes.SELECT });

describe('the own profile', () => {
  it('needs a session', async () => {
    expect((await put({ firstName: 'Lan' })).status).toBe(401);
    expect((await checkout({ phone: '0933000111' })).status).toBe(401);
  });

  it('changes only the given fields, of the signed-in person only', async () => {
    const { id, email, cookie } = await signedIn();
    const other = await testbed.addUser();
    const response = await put({ firstName: '  Lan ', role: 'ADMIN', email: 'x@example.com', id: other.id }, cookie);
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ user: { id, email, firstName: 'Lan', lastName: 'Người', role: 'USER' } });
    expect(JSON.stringify(response.body)).not.toMatch(/password|sessionVersion/i);
    expect((await stored(other.id)).first_name).toBe('Mới');
  });

  it('changes the gender and the birth date, and keeps the day as it is', async () => {
    const { cookie } = await signedIn();
    expect((await put({ gender: 'F', birthDate: '1998-05-20' }, cookie)).status).toBe(200);
    const { body } = await put({ gender: 'M' }, cookie);
    expect(body).toMatchObject({ user: { gender: 'M', birthDate: '1998-05-20' } });
  });

  it('refuses a wrong field or none, and saves nothing', async () => {
    const { id, cookie } = await signedIn();
    for (const wrong of [
      { firstName: ' ' },
      { lastName: null },
      { phone: 'x' },
      { address: 'abc' },
      { gender: 'X' },
      { birthDate: '2999-01-01' },
    ]) {
      const response = await put({ firstName: 'Lan', ...wrong }, cookie);
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ details: [{ path: Object.keys(wrong)[0] }] });
    }
    for (const nothing of [{}, { email: 'x@example.com' }]) {
      const response = await put(nothing, cookie);
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ reason: 'NOTHING_TO_CHANGE' });
    }
    expect((await stored(id)).first_name).toBe('Mới');
  });

  it('reports a complete profile after every change, as the points need it', async () => {
    const { id, cookie } = await signedIn();
    await put({ phone: '0933 000 111' }, cookie);
    expect(await publishedEvents()).toEqual([]);
    await put({ address: '5 Nguyễn Huệ' }, cookie);
    const event = { topic: 'identity.ProfileCompleted.v1', payload: { userId: id } };
    expect(await publishedEvents()).toEqual([event]);
    await put({ firstName: 'Lan' }, cookie);
    expect(await publishedEvents()).toEqual([event, event]);
  });

  it('keeps every field of changes that arrive at once', async () => {
    const { id, cookie } = await signedIn();
    const change = { firstName: 'Lan', phone: '0933000111', address: '5 Nguyễn Huệ' };
    const requests = Object.entries(change).flatMap(([field, value]) => [{ [field]: value }, { [field]: value }]);
    const responses = await Promise.all(requests.map((body) => put(body, cookie)));
    expect(responses.map(({ status }) => status)).toEqual(Array(6).fill(200));
    expect(await stored(id)).toEqual({ first_name: 'Lan', phone: '0933000111', address: '5 Nguyễn Huệ' });
  });
});

describe('the contact typed at checkout', () => {
  it('fills empty fields once and never replaces them', async () => {
    const { id, cookie } = await signedIn();
    const responses = await Promise.all([
      checkout({ phone: '+84 933 000 111' }, cookie),
      checkout({ phone: '+84 933 000 111' }, cookie),
    ]);
    expect(responses.map(({ status }) => status)).toEqual([200, 200]);
    expect(responses.flatMap(({ body }) => (body as { saved: string[] }).saved)).toEqual(['phone']);
    const typed = { phone: '0944000222', street: '5 Nguyễn Huệ', ward: '', city: 'TP HCM' };
    expect((await checkout(typed, cookie)).body).toEqual({ saved: ['address'] });
    expect((await checkout(typed, cookie)).body).toEqual({ saved: [] });
    expect(await stored(id)).toMatchObject({ phone: '0933000111', address: '5 Nguyễn Huệ, TP HCM' });
    // As in the shop so far: the points come with the next change of the profile, not from here.
    expect(await publishedEvents()).toEqual([]);
  });

  it('learns nothing about staff and admins, and nothing from half a number', async () => {
    for (const role of ['STAFF', 'ADMIN'] as const) {
      const { cookie } = await signedIn({ role });
      expect((await checkout({ phone: '0955000333' }, cookie)).body).toEqual({ saved: [] });
    }
    expect((await checkout({ phone: '0955' }, (await signedIn()).cookie)).body).toEqual({ saved: [] });
  });
});

describe('an order', () => {
  const order: IOrderContact = {
    phone: '0933000111',
    address: '5 Nguyễn Huệ',
    ward: null,
    district: null,
    city: 'TP HCM',
    isDeliveryAddress: true,
  };
  const unitOfWork = () => testbed.app.get<IUnitOfWork>(UNIT_OF_WORK);
  const facade = () => testbed.app.get(IdentityFacade);

  it('fills the contact in its own transaction', async () => {
    const { id } = await testbed.addUser();
    const failed = unitOfWork().run(async (transaction) => {
      await facade().learnFromOrder(id, order, transaction);
      throw new Error('The order could not be saved.');
    });
    await expect(failed).rejects.toThrow('The order could not be saved.');
    expect(await stored(id)).toMatchObject({ phone: null, address: null });
    await unitOfWork().run((transaction) => facade().learnFromOrder(id, order, transaction));
    expect(await stored(id)).toMatchObject({ phone: '0933000111', address: '5 Nguyễn Huệ, TP HCM' });
  });

  it('does not block another order of the same customer at the same moment', async () => {
    const { id } = await testbed.addUser();
    let added = 0;
    let release: () => void;
    const bothAdded = new Promise<void>((resolve) => {
      release = resolve;
    });
    const placeOrder = (requestKey: string) =>
      unitOfWork().run(async (transaction) => {
        // Any row that refers to the customer, as an order does.
        await testbed.sequelize.query(
          `INSERT INTO identity.customer_address (user_id, label, request_key, shipping, created_at, updated_at)
           VALUES (:id, '-', :requestKey, '{}', now(), now())`,
          { replacements: { id, requestKey }, transaction: toSequelizeTransaction(transaction) },
        );
        if (++added === 2) release();
        await bothAdded;
        await facade().learnFromOrder(id, order, transaction);
      });
    await Promise.all([placeOrder('a'), placeOrder('b')]);
    expect(await stored(id)).toMatchObject({ phone: '0933000111' });
  });
});
