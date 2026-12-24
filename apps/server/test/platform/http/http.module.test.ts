import {
  BadGatewayException,
  Body,
  Controller,
  HttpException,
  type INestApplication,
  Logger,
  Param,
  Post,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import {
  ConflictError,
  ForbiddenError,
  InvalidRequestError,
  NotFoundError,
  UnauthorizedError,
  UnavailableError,
} from '#common/domain/errors.js';
import { RateLimitedError } from '#common/domain/rate-limited.error.js';
import { HttpModule } from '#platform/http/http.module.js';

const ERRORS: Record<string, Error> = {
  invalid: new InvalidRequestError('Wrong.'),
  unauthorized: new UnauthorizedError('Who?'),
  forbidden: new ForbiddenError('No.'),
  missing: new NotFoundError('Gone.'),
  conflict: new ConflictError('Already paid.', { reason: 'ALREADY_PAID' }),
  unavailable: new UnavailableError('payOS does not answer.', { isRetryable: true }),
  limited: new RateLimitedError('Too many sign-ins.', 90, 'TOO_MANY_SIGN_INS'),
  throttled: new HttpException('Too many requests.', 429),
  'key-reused': new HttpException({ code: 'IDEMPOTENCY_KEY_REUSED', message: 'Another body.' }, 422),
  'bad-gateway': new BadGatewayException('secret upstream host'),
  crash: new Error('password=hunter2'),
};

@Controller()
class FailingController {
  @Post('errors/:name')
  fail(@Param('name') name: string) {
    throw ERRORS[name]!;
  }

  @Post('orders')
  create(@Body({ schema: z.object({ items: z.array(z.object({ quantity: z.int() })) }) }) body: unknown) {
    return body;
  }
}

let app: INestApplication<App>;
beforeAll(async () => {
  const module = await Test.createTestingModule({
    imports: [HttpModule],
    controllers: [FailingController],
  }).compile();
  app = module.createNestApplication<INestApplication<App>>({ logger: false });
  await app.init();
});
afterAll(() => app.close());

describe('error responses', () => {
  it.each([
    ['invalid', 400, { error: 'Wrong.', code: 'invalid_request' }],
    ['unauthorized', 401, { error: 'Who?', code: 'unauthorized' }],
    ['forbidden', 403, { error: 'No.', code: 'forbidden' }],
    ['missing', 404, { error: 'Gone.', code: 'not_found' }],
    ['conflict', 409, { error: 'Already paid.', code: 'conflict', reason: 'ALREADY_PAID' }],
    ['unavailable', 503, { error: 'payOS does not answer.', code: 'unavailable', retryable: true }],
    ['throttled', 429, { error: 'Too many requests.', code: 'rate_limited', retryable: true }],
    ['key-reused', 422, { error: 'Another body.', code: 'invalid_request', reason: 'IDEMPOTENCY_KEY_REUSED' }],
  ])('%s is answered with %i', async (name, status, body) => {
    const response = await request(app.getHttpServer()).post(`/errors/${name}`);
    expect(response.status).toBe(status);
    expect(response.body).toEqual(body);
  });

  it('tells a client that is too fast how long to wait', async () => {
    const response = await request(app.getHttpServer()).post('/errors/limited');
    expect(response.status).toBe(429);
    expect(response.headers['retry-after']).toBe('90');
    expect(response.body).toMatchObject({ code: 'rate_limited', reason: 'TOO_MANY_SIGN_INS', retryable: true });
  });

  it.each(['crash', 'bad-gateway'])('logs %s and hides what happened', async (name) => {
    const logged = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const response = await request(app.getHttpServer()).post(`/errors/${name}`);
    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: 'Something went wrong. Please try again.', code: 'internal' });
    expect(logged).toHaveBeenCalledWith(ERRORS[name]);
  });

  it('names every wrong field of a body', async () => {
    const response = await request(app.getHttpServer())
      .post('/orders')
      .send({ items: [{ quantity: 1 }, { quantity: 'two' }] });
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      code: 'invalid_request',
      details: [{ path: 'items.1.quantity', message: expect.any(String) }],
    });
  });

  it.each([
    ['a route that does not exist', '/nope', '{}', 404, 'not_found'],
    ['a body that is not JSON', '/orders', '{', 400, 'invalid_request'],
    ['a body that is too large', '/orders', JSON.stringify('x'.repeat(200_000)), 413, 'invalid_request'],
  ])('answers %s in the same shape', async (_, url, body, status, code) => {
    const response = await request(app.getHttpServer()).post(url).type('json').send(body);
    expect(response.status).toBe(status);
    expect(response.body).toEqual({ error: expect.any(String), code });
  });
});
