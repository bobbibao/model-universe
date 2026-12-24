import type { IDeliveryAddress } from '@mu/domain';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { InvalidRequestError } from '#common/domain/errors.js';
import { ProfileFacade } from '#modules/customers/profile/index.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { startApi } from '#test/support/test-apps.js';

const URL = '/api/v1/addresses';
const customer = signedInAs({ userId: 1, role: 'USER' });
const stranger = signedInAs({ userId: 2, role: 'USER' });

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
beforeAll(async () => {
  app = await startApi();
  sequelize = app.get(Sequelize);
  await sequelize.query(`INSERT INTO identity."user"
      (id, email, password_hash, first_name, last_name, created_at, updated_at)
    SELECT id, id || '@test.example', '-', 'Test', 'User', now(), now() FROM unnest(ARRAY[1, 2]) id`);
});
afterAll(() => app.close());
beforeEach(() => sequelize.query('TRUNCATE identity.customer_address'));

const http = () => request(app.getHttpServer());
const recipient = { recipientName: 'Nguyễn An', phone: '0901234567' };
const typed = { ...recipient, address: '12 Lê Lợi', ward: 'Bến Nghé', district: 'Quận 1', city: 'TP.HCM' };
const delivery: IDeliveryAddress = {
  provinceCode: '79',
  provinceName: 'Hồ Chí Minh',
  districtCode: '760',
  districtName: 'Quận 1',
  communeCode: '26734',
  communeName: 'Bến Nghé',
  street: '12 Lê Lợi',
  latitude: null,
  longitude: null,
};
let sequence = 0;
const add = (body: object, actor = customer) =>
  http()
    .post(URL)
    .set(actor)
    .send({ label: 'Home', shipping: typed, requestKey: `request-${sequence++}`, ...body });
interface ISaved {
  readonly id: number;
  readonly version: number;
}
const saved = async (body: object = {}): Promise<ISaved> => (await add(body).expect(200)).body as ISaved;
const book = async (actor = customer) => (await http().get(URL).set(actor).expect(200)).body as ISaved[];

describe('access', () => {
  it('needs somebody signed in', async () => {
    await http().get(URL).expect(401);
    await http().post(URL).send({}).expect(401);
    await http().put(`${URL}/1`).send({}).expect(401);
    await http().post(`${URL}/1/remove`).send({}).expect(401);
  });

  it('hides the addresses of others, even from an admin', async () => {
    const { id } = await saved();
    for (const actor of [stranger, signedInAs({ userId: 2, role: 'ADMIN', isOwner: true })]) {
      expect(await book(actor)).toEqual([]);
      const change = { label: 'Mine', shipping: typed, expectedVersion: 99 };
      await http().put(`${URL}/${id}`).set(actor).send(change).expect(404);
      await http().post(`${URL}/${id}/remove`).set(actor).send({ expectedVersion: 99 }).expect(404);
    }
    expect(await book()).toHaveLength(1);
    const profile = app.get(ProfileFacade);
    expect(await profile.findAddress(1, id)).toMatchObject({ id, label: 'Home' });
    expect(await profile.findAddress(2, id)).toBeNull();
    expect(await profile.listAddresses(2)).toEqual([]);
  });
});

describe('saving an address', () => {
  it('keeps what the customer typed', async () => {
    expect((await add({ label: ' Home ' })).body).toEqual({
      id: expect.any(Number) as number,
      label: 'Home',
      shipping: { ...typed, note: null },
      delivery: null,
      version: 1,
    });
  });

  it('writes the lines of a chosen area itself', async () => {
    const { body } = await add({
      shipping: { ...recipient, address: 'x', city: 'Elsewhere' },
      delivery: { ...delivery, latitude: 200 },
    });
    expect(body).toMatchObject({
      shipping: { address: '12 Lê Lợi', ward: 'Bến Nghé', district: 'Quận 1', city: 'Hồ Chí Minh' },
      delivery: { latitude: null },
    });
  });

  it.each([
    { label: ' ' },
    { label: 'A'.repeat(81) },
    { shipping: {} },
    { shipping: { ...typed, phone: '123' } },
    { shipping: { ...typed, address: '12' } },
    { shipping: { ...typed, city: '' } },
    { shipping: { ...typed, note: 'A'.repeat(501) } },
    { requestKey: 'short' },
    { delivery: { ...delivery, street: '12' } },
    { delivery: { ...delivery, districtCode: '' } },
    { delivery: { ...delivery, communeName: '' } },
  ])('refuses %j', async (body) => {
    await add(body).expect(400);
  });

  it('accepts an area of two levels without a district', async () => {
    const twoLevels = { ...delivery, communeCode: 'P29C0120', districtCode: '', districtName: '' };
    await add({ delivery: twoLevels }).expect(200);
  });

  it('answers a repeated request with the same address, and refuses its key for another one', async () => {
    const requestKey = 'the-same-request';
    const first = await saved({ requestKey });
    expect(await saved({ requestKey })).toEqual(first);
    const other = await add({ requestKey, label: 'Office' }).expect(409);
    expect(other.body).toMatchObject({ reason: 'ADDRESS_CHANGED' });
  });

  it('keeps one entry for one place, also when it is saved twice at once', async () => {
    const { id } = await saved();
    const same = { ...typed, recipientName: 'NGUYỄN AN', phone: '+84 901 234 567', address: '12, lê lợi' };
    expect(await saved({ label: 'Office', shipping: same })).toMatchObject({ id, label: 'Office', version: 2 });
    const elsewhere = { shipping: { ...typed, address: '99 Hai Bà Trưng' } };
    await Promise.all([saved(elsewhere), saved(elsewhere)]);
    expect(await book()).toHaveLength(2);
  });

  it('stops at twenty', async () => {
    for (let number = 10; number < 30; number++) await saved({ shipping: { ...typed, address: `${number} Lê Lợi` } });
    const { body } = await add({ shipping: { ...typed, address: '30 Lê Lợi' } }).expect(409);
    expect(body).toMatchObject({ reason: 'ADDRESS_LIMIT' });
    expect((await add({ shipping: { ...typed, address: '10 Lê Lợi' } })).status).toBe(200);
  });
});

describe('a saved address', () => {
  it('changes only from the version the customer saw', async () => {
    const { id } = await saved();
    const change = { label: 'Office', shipping: typed, expectedVersion: 1 };
    const send = () => http().put(`${URL}/${id}`).set(customer).send(change);
    expect((await send().expect(200)).body).toMatchObject({ id, label: 'Office', version: 2 });
    expect((await send().expect(409)).body).toMatchObject({ reason: 'ADDRESS_CHANGED' });
  });

  it('replaces the entry it becomes equal to', async () => {
    await saved();
    const { id } = await saved({ shipping: { ...typed, address: '99 Hai Bà Trưng' } });
    await http()
      .put(`${URL}/${id}`)
      .set(customer)
      .send({ label: 'Home', shipping: typed, expectedVersion: 1 })
      .expect(200);
    expect(await book()).toMatchObject([{ id }]);
  });

  it('is removed once', async () => {
    const { id } = await saved();
    const remove = (expectedVersion: number) =>
      http().post(`${URL}/${id}/remove`).set(customer).send({ expectedVersion });
    await remove(2).expect(409);
    expect((await remove(1).expect(200)).body).toEqual({ removed: true });
    await remove(1).expect(404);
  });
});

describe('the address of a paid order', () => {
  const remember = (street = delivery.street) =>
    app.get(ProfileFacade).rememberAddress(1, recipient, { ...delivery, street });

  it('joins the book once', async () => {
    await Promise.all([remember(), remember()]);
    expect(await book()).toMatchObject([
      { label: '12 Lê Lợi, Bến Nghé, Quận 1, Hồ Chí Minh', shipping: { ...recipient, note: '' }, delivery, version: 1 },
    ]);
  });

  it('moves to the top when it is there already', async () => {
    const { id } = await saved({ delivery });
    const { id: later } = await saved({ shipping: { ...typed, address: '99 Hai Bà Trưng' } });
    expect((await book()).map((address) => address.id)).toEqual([later, id]);
    await remember();
    expect((await book()).map((address) => address.id)).toEqual([id, later]);
  });

  it('leaves a full book alone', async () => {
    for (let number = 10; number < 30; number++) await remember(`${number} Lê Lợi`);
    await remember('30 Lê Lợi');
    expect(await book()).toHaveLength(20);
  });
});

it('records a choice about cookies without who made it', async () => {
  await http().post('/api/v1/consent').send({ analytics: true }).expect(400);
  await http().post('/api/v1/consent').set(customer).send({ analytics: true, marketing: false }).expect(201);
  const rows = await sequelize.query('SELECT * FROM identity.consent_log', { type: QueryTypes.SELECT });
  expect(rows).toEqual([
    { id: expect.any(Number) as number, analytics: true, marketing: false, created_at: expect.any(Date) as Date },
  ]);
});

/** Last: it changes the app for the tests after it. */
it('asks the courier about the area, when there is one', async () => {
  app.get(ProfileFacade).confirmAreasWith({
    confirm: (address) =>
      address.communeCode === delivery.communeCode
        ? Promise.resolve({ ...address, communeName: 'Phường Bến Nghé' })
        : Promise.reject(new InvalidRequestError('Not in this district.', { reason: 'ADDRESS_INVALID' })),
  });
  expect((await add({ delivery })).body).toMatchObject({ shipping: { ward: 'Phường Bến Nghé' } });
  const refused = await add({ delivery: { ...delivery, communeCode: '1' } }).expect(400);
  expect(refused.body).toMatchObject({ reason: 'ADDRESS_INVALID' });
});
