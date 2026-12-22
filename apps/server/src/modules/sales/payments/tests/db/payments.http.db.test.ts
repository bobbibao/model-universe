import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { providerTransaction } from '../../../../../../test/fakes/fake-payment-gateway.js';
import { createPaymentsTestbed } from '../../../../../../test/fakes/payments-testbed.js';
import { signedInAs } from '../../../../../../test/support/fake-actor.resolver.js';
import { createApiDocument } from '../../../../../platform/http/api-document.js';

const customer = signedInAs({ userId: 1, role: 'USER' });
const stranger = signedInAs({ userId: 2, role: 'USER' });
const staff = signedInAs({ userId: 8, role: 'STAFF' });
const admin = signedInAs({ userId: 9, role: 'ADMIN' });

let bed: Awaited<ReturnType<typeof createPaymentsTestbed>>;
beforeAll(async () => {
  bed = await createPaymentsTestbed();
});
afterAll(() => bed.app.close());
const http = () => request(bed.app.getHttpServer());
const call = (method: 'get' | 'post', url: string) => (method === 'get' ? http().get(url) : http().post(url).send({}));

let sequence = 0;
const recordMoney = (path: string, body: object, headers: object = { 'Idempotency-Key': `key-${sequence++}` }) =>
  http()
    .post(`/api/v1/admin/orders/${path}`)
    .set({ ...admin, ...headers })
    .send(body);
const verifiedMoney = (amountVnd: number) => ({
  amountVnd,
  externalReference: ` ft-http-${sequence++} `,
  reason: 'Bank statement',
  moneyVerified: true,
});

describe('payOS webhook', () => {
  const webhook = (body: object) => http().post('/api/payments/payos/webhook').send(body);

  it('takes a customer from the QR to the paid order', async () => {
    const id = await bed.orders.add();
    const created = await http().post(`/api/v1/orders/${id}/payment-link`).set(customer).send({ locale: 'en' });
    const { providerOrderCode, returnUrl } = bed.gateway.created.at(-1)!;
    expect(created.status).toBe(200);
    expect(created.body).toMatchObject({
      amountVnd: 200_000,
      checkoutUrl: `https://pay.payos.vn/web/${providerOrderCode}`,
    });
    expect(returnUrl).toBe(`https://shop.example/en/thank-you?orderId=${id}&payment=return`);

    const payment = {
      providerOrderCode,
      amountVnd: 200_000,
      transactions: [providerTransaction('FTHTTP0001', 200_000)],
      verifiedBy: 'payos_webhook',
    };
    await webhook({ signature: 'valid', payment }).expect(200, { recorded: true });
    const paid = await http().get(`/api/v1/orders/${id}/payment`).set(customer);
    expect(paid.body).toMatchObject({ paid: true, prepaidVnd: 200_000, link: null });
    await http()
      .post(`/api/v1/orders/${id}/payment/reconcile`)
      .set(customer)
      .expect(200, paid.body as object);
  });

  it('acknowledges what is not a payment of this shop and refuses a bad signature', async () => {
    const payment = { providerOrderCode: 123, amountVnd: 3000, transactions: [], verifiedBy: 'payos_webhook' };
    await webhook({ signature: 'valid', payment }).expect(200, { recorded: false });
    await webhook({ signature: 'valid' }).expect(200, { recorded: false });
    const refused = await webhook({ signature: 'forged', payment });
    expect(refused.status).toBe(401);
    expect(refused.body).toEqual({ error: 'Invalid payment signature.', code: 'unauthorized' });
  });
});

describe('access', () => {
  const customerRoutes = [
    ['get', 'payment'],
    ['post', 'payment-link'],
    ['post', 'payment/reconcile'],
  ] as const;
  const adminRoutes = [
    ['get', 'payment'],
    ['post', 'prepayments'],
    ['post', 'collection'],
    ['post', 'payment/reconcile'],
  ] as const;

  it.each(customerRoutes)('%s /orders/:id/%s is for the owner only', async (method, path) => {
    const id = await bed.orders.add();
    const send = (headers: Record<string, string>) => call(method, `/api/v1/orders/${id}/${path}`).set(headers);
    expect((await send({})).status).toBe(401);
    expect((await send(stranger)).status).toBe(404);
    expect((await send(customer)).status).toBe(200);
  });

  it.each(adminRoutes)('%s /admin/orders/:id/%s is closed to customers', async (method, path) => {
    const id = await bed.orders.add();
    const send = (headers: Record<string, string>) =>
      call(method, `/api/v1/admin/orders/${id}/${path}`).set({ 'Idempotency-Key': 'access', ...headers });
    expect((await send({})).status).toBe(401);
    expect((await send(customer)).status).toBe(403);
    // Staff see payments but never handle money.
    expect((await send(staff)).status).toBe(method === 'get' ? 200 : 403);
  });
});

describe('money staff verify', () => {
  it('is recorded once for one idempotency key', async () => {
    const id = await bed.orders.add();
    const body = { kind: 'receipt', ...verifiedMoney(200_000) };
    const key = { 'Idempotency-Key': 'receipt-1' };
    const first = await recordMoney(`${id}/prepayments`, body, key);
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ paid: true, prepaidVnd: 200_000 });
    expect((await recordMoney(`${id}/prepayments`, body, key)).body).toEqual(first.body);
    expect((await bed.orders.find(id))?.prepaidVnd).toBe(200_000);
  });

  it('confirms the cash of a delivered order', async () => {
    const id = await bed.orders.add({ prepaidVnd: 200_000, isOpen: false, awaitsCollection: true });
    const refused = await recordMoney(`${id}/collection`, verifiedMoney(700_000));
    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({ code: 'conflict', reason: 'COLLECTION_AMOUNT' });
    expect((await recordMoney(`${id}/collection`, verifiedMoney(800_000))).status).toBe(200);
  });

  it('needs an idempotency key', async () => {
    const id = await bed.orders.add();
    for (const path of ['prepayments', 'collection']) {
      const refused = await recordMoney(`${id}/${path}`, { kind: 'receipt', ...verifiedMoney(200_000) }, {});
      expect(refused.status).toBe(400);
      expect(refused.body).toMatchObject({ reason: 'IDEMPOTENCY_KEY_REQUIRED' });
    }
  });

  it.each<object>([
    { moneyVerified: false },
    { amountVnd: 200_000.5 },
    { amountVnd: 0 },
    { externalReference: 'short' },
    { reason: ' ' },
    { kind: 'refund' },
  ])('is refused with %o', async (wrong) => {
    const id = await bed.orders.add();
    const body = { kind: 'receipt', ...verifiedMoney(200_000), ...wrong };
    const refused = await recordMoney(`${id}/prepayments`, body);
    expect(refused.status).toBe(400);
    expect(refused.body).toMatchObject({ code: 'invalid_request' });
  });
});

it('refuses an order id that is not a number', async () => {
  await http().get('/api/v1/admin/orders/nonsense/payment').set(admin).expect(400);
});

it('describes its routes and answers in OpenAPI', () => {
  const { paths } = createApiDocument(bed.app);
  expect(Object.keys(paths).filter((path) => path.includes('payment') || path.includes('collection'))).toHaveLength(8);
  expect(paths).toHaveProperty(
    ['/api/v1/orders/{orderId}/payment', 'get', 'responses', '200', 'content', 'application/json', 'schema'],
    expect.objectContaining({ type: 'object' }),
  );
});
