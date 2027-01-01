import { Body, Controller, Module, Post } from '@nestjs/common';
import { Idempotent } from '@nestjs/idempotency';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { SignedIn } from '#platform/auth/access.decorator.js';
import { ConflictError } from '#common/domain/errors.js';
import { signedInAs } from '../support/fake-actor.resolver.js';
import { startApi } from '../support/test-apps.js';

let runs = 0;

@Controller('refunds')
class RefundsController {
  @SignedIn()
  @Idempotent({ required: true })
  @Post()
  refund(@Body() body: { amount: number }) {
    runs += 1;
    if (body.amount <= 0) throw new ConflictError('Nothing to refund.');
    return { run: runs, body };
  }
}

@Module({ controllers: [RefundsController] })
class RefundsModule {}

let app: NestExpressApplication;
beforeAll(async () => {
  app = await startApi({ imports: [RefundsModule] });
});
afterAll(() => app.close());
beforeEach(() => {
  runs = 0;
});

const anna = signedInAs({ userId: 1, role: 'USER' });
const binh = signedInAs({ userId: 2, role: 'USER' });
const refund = (person: Record<string, string>, key: string | null, body: object = { amount: 1000 }) =>
  request(app.getHttpServer())
    .post('/api/v1/refunds')
    .set(person)
    .set(key === null ? {} : { 'Idempotency-Key': key })
    .send(body);

it.each(['live', 'ready'])('answers /api/health/%s without a session', async (probe) => {
  const response = await request(app.getHttpServer()).get(`/api/health/${probe}`);
  expect(response.status).toBe(200);
});

it('returns the request id and the security headers', async () => {
  const response = await request(app.getHttpServer()).get('/api/v1/nope').set('X-Request-Id', 'order-page-1');
  expect(response.headers).toMatchObject({ 'x-request-id': 'order-page-1', 'x-content-type-options': 'nosniff' });
  expect(response.body).toMatchObject({ code: 'not_found' });
});

it('names a request whose body cannot be read', async () => {
  const response = await request(app.getHttpServer()).post('/api/v1/refunds').type('json').send('{');
  expect(response.status).toBe(400);
  expect(response.headers).toHaveProperty('x-request-id');
});

it('runs a repeated request once and replays its answer', async () => {
  const first = await refund(anna, 'key-1');
  const second = await refund(anna, 'key-1');
  expect(second.status).toBe(201);
  expect(second.body).toEqual(first.body);
  expect(runs).toBe(1);
});

it('keeps the keys of two people apart', async () => {
  await refund(anna, 'key-2');
  await refund(binh, 'key-2');
  expect(runs).toBe(2);
});

it('leaves the key of a refused request free for the corrected one', async () => {
  const refused = await refund(anna, 'key-4', { amount: 0 });
  expect(refused.status).toBe(409);
  const corrected = await refund(anna, 'key-4');
  expect(corrected.status).toBe(201);
  expect(corrected.body).toEqual({ run: 2, body: { amount: 1000 } });
});

it('refuses a missing key and a key used for another body', async () => {
  const missing = await refund(anna, null);
  expect(missing.status).toBe(400);
  expect(missing.body).toMatchObject({ code: 'invalid_request', reason: 'IDEMPOTENCY_KEY_REQUIRED' });
  await refund(anna, 'key-3');
  const reused = await refund(anna, 'key-3', { amount: 2000 });
  expect(reused.status).toBe(422);
  expect(reused.body).toMatchObject({ code: 'invalid_request', reason: 'IDEMPOTENCY_KEY_REUSED' });
});
