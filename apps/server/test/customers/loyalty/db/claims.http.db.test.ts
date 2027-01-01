import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { OBJECT_STORAGE } from '#common/application/object-storage.interface.js';
import { InMemoryObjectStorage } from '#test/fakes/in-memory-object.storage.js';
import { addOrder, addWaybill } from '#test/fakes/order-rows.js';
import { png } from '#test/fakes/pictures.js';
import { signedInAs } from '#test/support/fake-actor.resolver.js';
import { insertRow } from '#test/support/insert-row.js';
import { startApi } from '#test/support/test-apps.js';

const URL = '/api/v1/loyalty/claims';
const ADMIN_URL = '/api/v1/admin/loyalty';
const ADMIN_ID = 1;
const admin = signedInAs({ userId: ADMIN_ID, role: 'ADMIN' });

let app: Awaited<ReturnType<typeof startApi>>;
let sequelize: Sequelize;
const storage = new InMemoryObjectStorage();
let userId = 100;
let sequence = 0;
const addUser = (id: number) =>
  sequelize.query(
    `INSERT INTO identity."user" (id, email, password_hash, first_name, last_name, created_at, updated_at)
     VALUES (:id, :id || '@test.example', '-', 'Test', 'User', now(), now())`,
    { replacements: { id } },
  );
beforeAll(async () => {
  app = await startApi({ override: (builder) => builder.overrideProvider(OBJECT_STORAGE).useValue(storage) });
  sequelize = app.get(Sequelize);
  await addUser(ADMIN_ID);
});
afterAll(() => app.close());
beforeEach(() => addUser(++userId));

const http = () => request(app.getHttpServer());
const member = (id = userId) => signedInAs({ userId: id, role: 'USER' });
/** What the browser does: start, send, complete. */
const photo = async (actor = member(), purpose = 'loyalty_claim', sample = String(sequence++)): Promise<number> => {
  const content = png(sample);
  const start = { purpose, mimeType: 'image/png', sizeBytes: content.length };
  const { body } = await http().post('/api/v1/uploads').set(actor).send(start).expect(201);
  const { uploadId, url } = body as { uploadId: string; url: string };
  storage.upload(url, content);
  const complete = { purpose, originalName: 'invoice.png' };
  const file = await http().post(`/api/v1/uploads/${uploadId}/complete`).set(actor).send(complete).expect(201);
  return (file.body as { id: number }).id;
};
const claimOf = (evidenceIds: readonly number[], body: object = {}) => ({
  transactionReference: `hoa-don-${userId}-0001`,
  transactionDate: '2024-05-01T00:00:00Z',
  claimedVnd: 900_000,
  evidenceIds,
  ...body,
});
const submit = (body: object, id = userId) => http().post(URL).set(member(id)).send(body);
const submitted = async (body: object = {}): Promise<number> =>
  ((await submit(claimOf([await photo()], body)).expect(201)).body as { id: number }).id;
const review = (id: number, body: object = {}) =>
  http()
    .post(`${ADMIN_URL}/claims/${id}/review`)
    .set(admin)
    .send({
      decision: 'approved',
      reason: 'Checked',
      recognizedVnd: 900_000,
      verifiedReference: `invoice-${id}`,
      transactionVerified: true,
      ...body,
    });
const ledger = () =>
  sequelize.query(
    `SELECT source_reference, balance_delta, lifetime_delta, actor_user_id FROM loyalty.loyalty_ledger
      WHERE user_id = :userId`,
    { replacements: { userId }, type: QueryTypes.SELECT },
  );

describe('access', () => {
  it('needs somebody signed in, an admin to review, and hides the claims of others', async () => {
    const id = await submitted();
    await http().post(URL).send({}).expect(401);
    await http().get(`${URL}/${id}`).expect(401);
    for (const actor of [member(ADMIN_ID), admin]) await http().get(`${URL}/${id}`).set(actor).expect(404);
    await http().get(`${ADMIN_URL}/claims/${id}`).expect(401);
    await http().post(`${ADMIN_URL}/claims/${id}/review`).send({}).expect(401);
    for (const actor of [member(), signedInAs({ userId: 2, role: 'STAFF' })]) {
      await http().get(`${ADMIN_URL}/claims/${id}`).set(actor).expect(403);
      await http().post(`${ADMIN_URL}/claims/${id}/review`).set(actor).send({}).expect(403);
    }
  });
});

describe('a claim', () => {
  it('is kept once per reference of the member, with its photos', async () => {
    const claim = claimOf([await photo()]);
    const [first, second] = await Promise.all([submit(claim), submit(claim)]);
    expect([first.status, second.status]).toEqual([201, 201]);
    expect(second.body).toEqual(first.body);
    await submit({ ...claim, claimedVnd: 1 }).expect(409);
    const { id } = first.body as { id: number };
    const { body } = await http().get(`${URL}/${id}`).set(member()).expect(200);
    expect(body).toMatchObject({ status: 'submitted', evidence: [{ originalName: 'invoice.png' }] });
    expect(JSON.stringify(body)).not.toMatch(/reviewedByUserId|sha256|uploadedBy/);
    const seen = await http().get(`${ADMIN_URL}/claims/${id}`).set(admin).expect(200);
    expect(seen.body).toMatchObject({ customer: { email: `${userId}@test.example` }, evidence: [{}] });
    const queue = await http().get(ADMIN_URL).set(admin).expect(200);
    expect((queue.body as { claims: { id: number }[] }).claims.map((row) => row.id)).toContain(id);
  });

  it('refuses a photo of somebody else, of another claim or for another purpose, and a future date', async () => {
    const used = await photo();
    await submit(claimOf([used])).expect(201);
    for (const evidenceId of [used, await photo(member(ADMIN_ID)), await photo(member(), 'pawn')])
      await submit(claimOf([evidenceId], { transactionReference: 'hoa-don-0002' })).expect(404);
    const own = await photo();
    await submit(claimOf([own], { transactionReference: 'hoa-don-0002', transactionDate: '2999-01-01' })).expect(400);
    await submit(claimOf([own, own])).expect(400);
    const { body } = await http().get('/api/v1/loyalty').set(member()).expect(200);
    expect((body as { claims: unknown[] }).claims).toHaveLength(1);
  });
});

describe('the review', () => {
  it('gives no points before the loyalty policy is approved', async () => {
    const id = await submitted();
    await review(id).expect(409);
    expect(await ledger()).toEqual([]);
    await insertRow(sequelize, 'policies.commerce_policy', {
      name: 'loyalty',
      version: 1,
      settings: '{}',
      reason: '-',
      approved_by_user_id: ADMIN_ID,
      created_at: new Date(),
    });
    await Promise.all([review(id), review(id)]);
    await review(id).expect(409);
    expect(await ledger()).toEqual([
      { source_reference: `historical:INVOICE-${id}`, balance_delta: 22, lifetime_delta: 22, actor_user_id: ADMIN_ID },
    ]);
  });

  it('gives points for one purchase once, whoever claims it', async () => {
    const first = await submitted();
    await addUser(++userId);
    const second = await submitted();
    const verifiedReference = 'same-invoice';
    const results = await Promise.all([review(first, { verifiedReference }), review(second, { verifiedReference })]);
    expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
  });

  it('needs the purchase checked, and refuses one the shop recorded', async () => {
    const id = await submitted();
    await review(id, { transactionVerified: false }).expect(400);
    await review(id, { verifiedReference: 'order:12345' }).expect(409);
    expect(await ledger()).toEqual([]);
  });

  it('can refuse, and then it is over', async () => {
    const id = await submitted();
    const { body } = await review(id, { decision: 'rejected', reason: 'Not ours' }).expect(200);
    expect(body).toMatchObject({ status: 'rejected', reviewReason: 'Not ours', recognizedVnd: null });
    await review(id).expect(409);
    expect(await ledger()).toEqual([]);
  });
});

describe('historical purchase evidence', () => {
  it('accepts a purchase without an invoice and awards only the verified goods amount', async () => {
    const id = await submitted({
      transactionReference: undefined,
      productName: 'Sample kit',
      quantity: 2,
      channel: 'Zalo',
      claimedVnd: 2_000_000,
    });
    expect(await ledger()).toEqual([]);
    await review(id, { decision: 'checking' }).expect(200);
    await review(id, { decision: 'needs_evidence' }).expect(200);
    const path = `${URL}/${id}/update`;
    const extra = { action: 'supplement', evidenceIds: [await photo()] };
    await http().post(path).send(extra).expect(401);
    await http().post(path).set(member(ADMIN_ID)).send(extra).expect(404);
    await http()
      .post(path)
      .set(member())
      .send({ ...extra, evidenceIds: [] })
      .expect(400);
    await http()
      .post(path)
      .set(member())
      .send({ ...extra, evidenceIds: [await photo(admin)] })
      .expect(404);
    for (let attempt = 0; attempt < 2; attempt += 1) await http().post(path).set(member()).send(extra).expect(200);
    const detail = await review(id, { recognizedVnd: 1_800_000 }).expect(200);
    expect(detail.body).toMatchObject({
      productName: 'Sample kit',
      quantity: 2,
      channel: 'Zalo',
      status: 'approved',
      awardedPoints: 45,
    });
    expect((detail.body as { evidence: unknown[] }).evidence).toHaveLength(2);
    await http().post(path).set(member()).send({ action: 'cancel' }).expect(409);
    expect(await ledger()).toEqual([expect.objectContaining({ balance_delta: 45, lifetime_delta: 45 })]);
  });

  it('allows the owner to cancel a pending claim without credit', async () => {
    const id = await submitted();
    await http().post(`${URL}/${id}/update`).set(member()).send({ action: 'cancel' }).expect(200);
    await review(id).expect(409);
    expect(await ledger()).toEqual([]);
  });
});

it('warns about matching proof without denying two distinct purchases', async () => {
  const first = await submit(claimOf([await photo(member(), 'loyalty_claim', 'same')])).expect(201);
  await addUser(++userId);
  const second = await submit(claimOf([await photo(member(), 'loyalty_claim', 'same')])).expect(201);
  const ids = [first, second].map((response) => (response.body as { id: number }).id);
  const queue = await http().get(ADMIN_URL).set(admin).expect(200);
  expect((queue.body as { repeatedEvidence: number[][] }).repeatedEvidence).toContainEqual(expect.arrayContaining(ids));
  for (const id of ids) await review(id).expect(200);
});

it('accepts competing claims until the first approval and blocks another credit under a different reference', async () => {
  const orderCode = 'SHARED-ORDER';
  const first = await submitted({ orderCode });
  await addUser(++userId);
  const second = await submitted({ orderCode });
  const results = await Promise.all([review(first), review(second)]);
  expect(results.map((row) => row.status).sort()).toEqual([200, 409]);
  await addUser(++userId);
  await submit(claimOf([await photo()], { orderCode: orderCode.toLowerCase() })).expect(409);
});

it('blocks a website order even when staff enter another reference', async () => {
  const order = await addOrder(sequelize, [], { user_id: userId });
  const id = await submitted({ orderCode: `MU${order.id}` });
  const queue = await http().get(ADMIN_URL).set(admin).expect(200);
  expect(queue.body).toMatchObject({ recordedOrders: [order.id] });
  await review(id).expect(409);
  expect(await ledger()).toEqual([]);
});

it('appends a correction once and rolls back a withdrawal that exceeds the remaining wallet', async () => {
  const id = await submitted();
  await review(id).expect(200);
  const correction = { decision: 'corrected', recognizedVnd: 400_000, requestKey: 'correct-once' };
  await Promise.all([review(id, correction).expect(200), review(id, correction).expect(200)]);
  expect(await ledger()).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ balance_delta: 22 }),
      expect.objectContaining({ balance_delta: -12, lifetime_delta: -12 }),
    ]),
  );
  expect(await ledger()).toHaveLength(2);
  await http()
    .post(`${ADMIN_URL}/adjustments`)
    .set(admin)
    .send({ userId, pointsDelta: -1, reason: 'Sample debit', requestKey: 'test-debit' })
    .expect(200);
  const refused = await review(id, { ...correction, requestKey: 'withdraw-all', recognizedVnd: 0 }).expect(409);
  expect(refused.body).toMatchObject({ reason: 'CLAIM_INSUFFICIENT_POINTS' });
  const detail = await http().get(`${URL}/${id}`).set(member()).expect(200);
  expect(detail.body).toMatchObject({ awardedPoints: 10, recognizedVnd: 400_000 });
  expect(await ledger()).toHaveLength(3);
});

it('raises the member tier and withdraws the credit without creating sales', async () => {
  const id = await submitted({ claimedVnd: 6_000_000 });
  await review(id, { recognizedVnd: 6_000_000 }).expect(200);
  const balances = async () =>
    ((await http().get('/api/v1/loyalty').set(member()).expect(200)).body as { balances: unknown }).balances;
  expect(await balances()).toMatchObject({ available: 150, lifetime: 150, tier: { name: 'BRONZE' } });
  const withdrawal = { decision: 'corrected', recognizedVnd: 0, requestKey: 'withdraw-credit' };
  await review(id, withdrawal).expect(200);
  await review(id, withdrawal).expect(200);
  expect(await balances()).toMatchObject({ available: 0, lifetime: 0, tier: { name: 'MEMBER' } });
  expect(await ledger()).toHaveLength(2);
  expect(
    await sequelize.query('SELECT id FROM orders."order" WHERE user_id=:userId', {
      replacements: { userId },
      type: QueryTypes.SELECT,
    }),
  ).toEqual([]);
});

it.each(['transferCode', 'trackingCode'] as const)(
  'matches a website order by %s without its order number',
  async (field) => {
    const { id: orderId } = await addOrder(sequelize, [], { user_id: userId });
    const code = `bank-or-carrier-${orderId}`;
    if (field === 'transferCode') {
      await insertRow(sequelize, 'payments.order_prepayment', {
        order_id: orderId,
        kind: 'receipt',
        amount_vnd: 900000,
        external_reference: `PAYOS-${code}`,
        reason: 'Test',
      });
    } else {
      const id = await addWaybill(sequelize, orderId);
      await sequelize.query('UPDATE shipping.order_shipment SET tracking_number=:code WHERE id=:id', {
        replacements: { id, code },
      });
    }
    const claimId = await submitted({ [field]: code });
    await review(claimId).expect(409);
    expect(await ledger()).toEqual([]);
    const queue = await http().get(ADMIN_URL).set(admin).expect(200);
    expect(queue.body).toMatchObject({ recordedPurchases: expect.arrayContaining([{ claimId, orderId }]) });
  },
);

it('does not mistake a numeric bank reference for a website order ID', async () => {
  const { id } = await addOrder(sequelize, [], { user_id: userId });
  await review(await submitted({ transferCode: String(id) })).expect(200);
});

it('keeps the type of a numeric bank reference confirmed by staff', async () => {
  const { id } = await addOrder(sequelize, [], { user_id: userId });
  const transferCode = String(id).padStart(10, '0');
  await review(await submitted({ transferCode }), { verifiedReference: transferCode }).expect(200);
});

it('credits a bank transfer only once with or without its payOS prefix', async () => {
  const transferCode = 'FT12345678';
  const first = await submitted({ transferCode });
  await addUser(++userId);
  const second = await submitted({ transferCode: 'PAYOS-' + transferCode });
  await review(first).expect(200);
  await review(second).expect(409);
  expect(await ledger()).toEqual([]);
});
