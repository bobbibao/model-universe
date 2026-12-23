import { createHmac } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PayosPayoutGateway } from '#modules/sales/refunds/infrastructure/payos/payos-payout.gateway.js';

const CHECKSUM_KEY = 'fake-checksum-key';
type Fields = Record<string, unknown>;

const sorted = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(sorted);
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(
    Object.entries(value)
      .toSorted(([left], [right]) => (left < right ? -1 : 1))
      .map(([key, field]) => [key, sorted(field)]),
  );
};
/** The `x-signature` of payOS payouts: HMAC-SHA256 of the sorted, URL-encoded fields. */
const sign = (data: Fields): string => {
  const text = Object.entries(sorted(data) as Fields)
    .map(([key, field]) => {
      const written = typeof field === 'object' && field !== null ? JSON.stringify(field) : (field ?? '');
      return `${encodeURIComponent(key)}=${encodeURIComponent(written as string | number)}`;
    })
    .join('&');
  return createHmac('sha256', CHECKSUM_KEY).update(text).digest('hex');
};

const request = {
  referenceId: 'MU-RF-12-0123456789abcdef',
  amountVnd: 200_000,
  description: 'MU hoan tien 12',
  bankBin: '970436',
  accountNumber: '0071000123456',
};
const payout = {
  id: 'po1',
  referenceId: request.referenceId,
  category: null,
  approvalState: 'COMPLETED',
  createdAt: '2026-12-23T10:00:00+07:00',
  transactions: [
    {
      id: 'tx1',
      referenceId: request.referenceId,
      amount: 200_000,
      description: request.description,
      toBin: request.bankBin,
      toAccountNumber: request.accountNumber,
      toAccountName: null,
      reference: null,
      transactionDatetime: null,
      errorMessage: null,
      errorCode: null,
      state: 'SUCCEEDED',
    },
  ],
};
const read = {
  providerId: 'po1',
  referenceId: request.referenceId,
  transfers: [
    {
      transactionId: 'tx1',
      referenceId: request.referenceId,
      amountVnd: 200_000,
      bankBin: '970436',
      accountNumber: '0071000123456',
      state: 'SUCCEEDED',
    },
  ],
};
const page = (...payouts: Fields[]) => ({
  pagination: { limit: 2, offset: 0, total: payouts.length, count: payouts.length, hasMore: false },
  payouts,
});

const requests: { method: string; url: string; body: Fields; headers: Fields }[] = [];
let reply: (method: string, url: string) => { status?: number; data?: Fields; signature?: string | null };
let server: Server;
let gateway: PayosPayoutGateway;

beforeAll(async () => {
  server = createServer((incoming, response) => {
    let text = '';
    incoming.on('data', (chunk: Buffer) => (text += chunk.toString()));
    incoming.on('end', () => {
      const { method = '', url = '', headers } = incoming;
      requests.push({ method, url, headers, body: (text ? JSON.parse(text) : {}) as Fields });
      const { status = 200, data, signature = data ? sign(data) : null } = reply(method, url);
      response.writeHead(status, {
        'content-type': 'application/json',
        ...(signature && { 'x-signature': signature }),
      });
      response.end(JSON.stringify(data ? { code: '00', desc: 'success', data } : { code: '20', desc: 'refused' }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
});
afterAll(() => server.close());
const createGateway = (canSend: boolean) =>
  new PayosPayoutGateway({
    credentials: { clientId: 'fake-client', apiKey: 'fake-key', checksumKey: CHECKSUM_KEY },
    canSend,
    baseUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
  });
beforeEach(() => {
  requests.length = 0;
  reply = (_, url) => ({ data: url.includes('?') ? page(payout) : payout });
  gateway = createGateway(true);
});

const unconfirmed = { code: 'unavailable', reason: 'PAYOUT_UNCONFIRMED' };

describe('create', () => {
  it('signs the request, sends its reference as the key and reads the payout back', async () => {
    await expect(gateway.create(request)).resolves.toEqual(read);
    const body = {
      referenceId: request.referenceId,
      amount: 200_000,
      description: 'MU hoan tien 12',
      toBin: '970436',
      toAccountNumber: '0071000123456',
    };
    expect(requests.map(({ method, url }) => [method, url])).toEqual([
      ['POST', '/v1/payouts/'],
      ['GET', '/v1/payouts/po1'],
    ]);
    expect(requests[0]).toMatchObject({
      body,
      headers: { 'x-idempotency-key': request.referenceId, 'x-signature': sign(body) },
    });
  });

  it.each([400, 429, 500, 503])('is sent once when payOS answers %d', async (status) => {
    reply = () => ({ status });
    await expect(gateway.create(request)).rejects.toMatchObject(unconfirmed);
    expect(requests).toHaveLength(1);
  });
});

describe('an answer', () => {
  it.each([
    ['without a signature', null],
    ['with a wrong signature', 'ab'.repeat(32)],
  ])('%s is never believed', async (_, signature) => {
    reply = () => ({ data: payout, signature });
    await expect(gateway.get('po1')).rejects.toMatchObject(unconfirmed);
  });

  it('in a state nobody knows stays unconfirmed', async () => {
    const [transaction] = payout.transactions;
    reply = () => ({ data: { ...payout, transactions: [{ ...transaction, state: 'NEW_STATE' }] } });
    await expect(gateway.get('po1')).rejects.toMatchObject(unconfirmed);
  });
});

describe('findByReference', () => {
  it('reads the one payout of this reference', async () => {
    await expect(gateway.findByReference(request.referenceId)).resolves.toEqual(read);
    expect(requests[0]?.url).toBe(`/v1/payouts?referenceId=${request.referenceId}&limit=2`);
  });

  it('finds none', async () => {
    reply = () => ({ data: page() });
    await expect(gateway.findByReference(request.referenceId)).resolves.toBeNull();
  });

  it('refuses several', async () => {
    reply = () => ({ data: page(payout, { ...payout, id: 'po2' }) });
    await expect(gateway.findByReference(request.referenceId)).rejects.toMatchObject({ reason: 'PAYOUT_MISMATCH' });
  });
});

it('asks nobody without credentials', async () => {
  const off = new PayosPayoutGateway({ credentials: null, canSend: true });
  expect(off).toMatchObject({ isEnabled: false, canSend: false });
  await expect(off.create(request)).rejects.toMatchObject({ reason: 'PAYOUT_NOT_CONFIGURED' });
  expect(requests).toHaveLength(0);
});

it('sends nothing while the owner pays refunds by hand, and still answers for an earlier payout', async () => {
  const manual = createGateway(false);
  expect(manual).toMatchObject({ isEnabled: true, canSend: false });
  await expect(manual.create(request)).rejects.toMatchObject({ reason: 'PAYOUT_NOT_CONFIGURED' });
  expect(requests).toHaveLength(0);
  await expect(manual.get('po1')).resolves.toEqual(read);
});
