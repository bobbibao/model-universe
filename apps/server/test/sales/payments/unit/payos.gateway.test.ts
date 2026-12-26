import { createHmac } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PayosGateway } from '#modules/sales/payments/infrastructure/payos/payos.gateway.js';

const CHECKSUM_KEY = 'fake-checksum-key';
type Fields = Record<string, unknown>;

const sortKeys = (fields: Fields): Fields =>
  Object.fromEntries(Object.entries(fields).sort(([left], [right]) => (left < right ? -1 : 1)));

/** The signature payOS puts on its answers and webhooks: HMAC-SHA256 of the sorted fields. */
const sign = (data: Fields): string => {
  const text = Object.entries(sortKeys(data))
    .map(([key, field]) => {
      const written = Array.isArray(field) ? JSON.stringify((field as Fields[]).map(sortKeys)) : (field ?? '');
      return `${key}=${written as string | number}`;
    })
    .join('&');
  return createHmac('sha256', CHECKSUM_KEY).update(text).digest('hex');
};
const answer = (data: Fields) => ({ code: '00', desc: 'success', data, signature: sign(data) });

const requests: { method: string; url: string; body: Fields }[] = [];
let reply: { status: number; body: unknown };
let server: Server;
let gateway: PayosGateway;

beforeAll(async () => {
  server = createServer((request, response) => {
    let text = '';
    request.on('data', (chunk: Buffer) => (text += chunk.toString()));
    request.on('end', () => {
      const body = (text ? JSON.parse(text) : {}) as Fields;
      requests.push({ method: request.method ?? '', url: request.url ?? '', body });
      response.writeHead(reply.status, { 'content-type': 'application/json' }).end(JSON.stringify(reply.body));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
});
afterAll(() => server.close());
beforeEach(() => {
  requests.length = 0;
  gateway = new PayosGateway({
    credentials: { clientId: 'fake-client', apiKey: 'fake-key', checksumKey: CHECKSUM_KEY },
    baseUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
  });
});

const ORDER_CODE = 17_650_000_001_234;
const link = {
  providerOrderCode: ORDER_CODE,
  amountVnd: 200_000,
  description: 'MU7',
  itemName: 'Đơn hàng MU7',
  expiresAt: new Date('2026-12-01T00:00:00.900Z'),
  returnUrl: 'https://shop.test/return',
  cancelUrl: 'https://shop.test/cancel',
  buyer: { name: 'Nguyễn Văn A', phone: '0900000000', email: null },
};
const createdLink = {
  bin: '970422',
  accountNumber: 'VQR1',
  accountName: 'MODEL UNIVERSE',
  amount: 200_000,
  description: 'MU7',
  orderCode: ORDER_CODE,
  currency: 'VND',
  paymentLinkId: 'abc',
  status: 'PENDING',
  checkoutUrl: 'https://pay.payos.vn/web/abc',
  qrCode: '000201',
};
const transfer = {
  orderCode: ORDER_CODE,
  amount: 200_000,
  description: 'MU7',
  accountNumber: 'VQR1',
  reference: 'FT26123456',
  transactionDateTime: '2026-12-01 07:00:00',
  currency: 'VND',
  paymentLinkId: 'abc',
  code: '00',
  desc: 'success',
  counterAccountBankId: '970422',
  counterAccountBankName: ' ',
  counterAccountName: 'NGUYEN VAN A',
  counterAccountNumber: '0123456789',
  virtualAccountName: null,
  virtualAccountNumber: null,
};
const payer = { bankBin: '970422', bankName: null, accountNumber: '0123456789', accountName: 'NGUYEN VAN A' };
const signedWebhook = (data: Fields) => ({ code: '00', desc: 'success', success: true, data, signature: sign(data) });

describe('createLink', () => {
  it('sends the request in the words of payOS and returns the QR', async () => {
    reply = { status: 200, body: answer(createdLink) };
    await expect(gateway.createLink(link)).resolves.toEqual({
      outcome: 'created',
      details: {
        providerLinkId: 'abc',
        checkoutUrl: 'https://pay.payos.vn/web/abc',
        qrCode: '000201',
        bankBin: '970422',
        accountNumber: 'VQR1',
        accountName: 'MODEL UNIVERSE',
      },
    });
    expect(requests).toHaveLength(1);
    expect(requests[0]!.body).toMatchObject({
      orderCode: ORDER_CODE,
      amount: 200_000,
      expiredAt: Date.parse('2026-12-01T00:00:00Z') / 1000,
      buyerName: 'Nguyễn Văn A',
      items: [{ name: 'Đơn hàng MU7', quantity: 1, price: 200_000 }],
    });
    expect(requests[0]!.body).not.toHaveProperty('buyerEmail');
  });

  it('tells a used order code apart from a failure', async () => {
    reply = { status: 200, body: { code: '231', desc: 'Đơn thanh toán đã tồn tại' } };
    await expect(gateway.createLink(link)).resolves.toEqual({ outcome: 'duplicate_order_code' });
  });

  it('is never sent twice, and stops asking a payOS that stays down', async () => {
    reply = { status: 500, body: {} };
    for (let call = 1; call <= 5; call++) {
      await expect(gateway.createLink(link)).rejects.toMatchObject({
        code: 'unavailable',
        reason: 'PAYMENT_UNAVAILABLE',
        isRetryable: true,
      });
      expect(requests).toHaveLength(call);
    }
    await expect(gateway.createLink(link)).rejects.toMatchObject({ code: 'unavailable' });
    expect(requests).toHaveLength(5);
  });

  it('keeps asking after requests payOS refused', async () => {
    reply = { status: 400, body: { code: '20', desc: 'Thông tin truyền lên không đúng.' } };
    for (let call = 0; call < 8; call++) await expect(gateway.createLink(link)).rejects.toThrow();
    expect(requests).toHaveLength(8);
  });

  it('refuses an answer payOS did not sign', async () => {
    reply = { status: 200, body: { ...answer(createdLink), signature: sign({ ...createdLink, amount: 1 }) } };
    await expect(gateway.createLink(link)).rejects.toMatchObject({ code: 'unavailable' });
  });
});

describe('getLink and cancelLink', () => {
  const status = {
    id: 'abc',
    orderCode: ORDER_CODE,
    amount: 200_000,
    amountPaid: 200_000,
    amountRemaining: 0,
    status: 'PAID',
    createdAt: '2026-12-01T07:00:00+07:00',
    transactions: [transfer, { ...transfer, reference: '' }],
    canceledAt: null,
    cancellationReason: null,
  };

  it('reads the money and the paying accounts', async () => {
    reply = { status: 200, body: answer(status) };
    await expect(gateway.getLink(ORDER_CODE)).resolves.toEqual({
      providerOrderCode: ORDER_CODE,
      status: 'PAID',
      amountVnd: 200_000,
      transactions: [{ reference: 'FT26123456', amountVnd: 200_000, ...payer }],
      verifiedBy: 'payos_api',
    });
  });

  it('are repeated when payOS does not answer', async () => {
    reply = { status: 503, body: {} };
    await expect(gateway.getLink(ORDER_CODE)).rejects.toMatchObject({ code: 'unavailable' });
    expect(requests).toHaveLength(3);
  });

  it('cancels with a reason of at most 100 characters', async () => {
    reply = { status: 200, body: answer({ ...status, status: 'CANCELLED', transactions: [] }) };
    await gateway.cancelLink(ORDER_CODE, 'x'.repeat(150));
    expect(requests).toMatchObject([{ method: 'POST', body: { cancellationReason: 'x'.repeat(100) } }]);
  });
});

describe('verifyWebhook', () => {
  it('reads the payment of a webhook payOS signed', async () => {
    await expect(gateway.verifyWebhook(signedWebhook(transfer))).resolves.toEqual({
      providerOrderCode: ORDER_CODE,
      amountVnd: 200_000,
      transactions: [{ reference: 'FT26123456', amountVnd: 200_000, ...payer }],
      verifiedBy: 'payos_webhook',
    });
  });

  it('reports no payment when payOS says it failed', async () => {
    await expect(gateway.verifyWebhook(signedWebhook({ ...transfer, code: '01' }))).resolves.toBeNull();
  });

  it.each<[string, unknown]>([
    ['a changed amount', { ...signedWebhook(transfer), data: { ...transfer, amount: 900_000 } }],
    ['no signature', { data: transfer }],
    ['no data', { signature: 'x' }],
    ['no body', undefined],
    ['text', 'hello'],
  ])('refuses %s', async (_, body) => {
    await expect(gateway.verifyWebhook(body)).rejects.toMatchObject({ code: 'unauthorized' });
  });
});

it('without credentials is switched off and calls nobody', async () => {
  const off = new PayosGateway({ credentials: null });
  expect(off.isEnabled).toBe(false);
  await expect(off.createLink(link)).rejects.toMatchObject({ code: 'unavailable', reason: 'PAYMENT_UNAVAILABLE' });
  await expect(off.verifyWebhook(signedWebhook(transfer))).rejects.toMatchObject({ code: 'unavailable' });
  expect(requests).toEqual([]);
});
