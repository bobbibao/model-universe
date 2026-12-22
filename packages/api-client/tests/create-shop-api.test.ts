import type { Client } from 'openapi-fetch';
import { expect, it, vi } from 'vitest';
import { createShopApi } from '../src/index.js';

/** A path of the shape the shop API has, so this test does not change with the real document. */
interface ITestPaths {
  '/api/v1/orders/{orderId}/payment-link': {
    post: {
      parameters: { path: { orderId: number }; header: { 'Idempotency-Key': string } };
      requestBody: { content: { 'application/json': { locale: 'vi' | 'en' } } };
      responses: {
        201: { content: { 'application/json': { amountVnd: number } } };
        409: { content: { 'application/json': { error: string; code: string; reason?: string } } };
      };
    };
  };
}

const answering = (status: number, body: unknown) => {
  const fetch = vi.fn<(request: Request) => Promise<Response>>(() => Promise.resolve(Response.json(body, { status })));
  const api = createShopApi({ baseUrl: 'https://shop.example', headers: { 'X-Test': 'yes' }, fetch });
  return { fetch, api: api as unknown as Client<ITestPaths> };
};
const payOrder7 = {
  params: { path: { orderId: 7 }, header: { 'Idempotency-Key': 'key-1' } },
  body: { locale: 'vi' },
} as const;

it('sends the path, method, headers and body of the contract', async () => {
  const { api, fetch } = answering(201, { amountVnd: 128_000 });
  const { data, error } = await api.POST('/api/v1/orders/{orderId}/payment-link', payOrder7);
  expect(data?.amountVnd).toBe(128_000);
  expect(error).toBeUndefined();
  const request = fetch.mock.calls[0]![0];
  expect(request).toMatchObject({ method: 'POST', url: 'https://shop.example/api/v1/orders/7/payment-link' });
  expect(request.headers.get('Idempotency-Key')).toBe('key-1');
  expect(request.headers.get('X-Test')).toBe('yes');
  await expect(request.json()).resolves.toEqual({ locale: 'vi' });
});

it('returns the error body of a refused call instead of throwing', async () => {
  const { api } = answering(409, { error: 'Already paid.', code: 'conflict', reason: 'ALREADY_PAID' });
  const { data, error, response } = await api.POST('/api/v1/orders/{orderId}/payment-link', payOrder7);
  expect(data).toBeUndefined();
  expect(response.status).toBe(409);
  expect(error?.reason).toBe('ALREADY_PAID');
});
