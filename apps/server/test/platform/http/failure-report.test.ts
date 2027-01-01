import {
  Controller,
  Get,
  Global,
  type INestApplication,
  Module,
  Param,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { type IIncident, INCIDENT_LOG } from '#common/application/incident-log.interface.js';
import { ConflictError, UnavailableError } from '#common/domain/errors.js';
import { HttpModule } from '#platform/http/http.module.js';

const ERRORS: Record<string, Error> = {
  crash: new TypeError('x is undefined'),
  provider: new UnavailableError('payOS does not answer.', { reason: 'PAYOS_DOWN' }),
  conflict: new ConflictError('Already paid.'),
  text: Object.assign(new Error('invalid byte sequence'), { original: { code: '22021' } }),
  health: new ServiceUnavailableException('Redis is down.'),
};
const report = vi.fn<(incident: IIncident) => string>(() => 'K7M2QX');

@Controller()
class FailingController {
  @Get('orders/:name')
  fail(@Param('name') name: string) {
    throw ERRORS[name]!;
  }
}

@Global()
@Module({ providers: [{ provide: INCIDENT_LOG, useValue: { report } }], exports: [INCIDENT_LOG] })
class FakeIncidentsModule {}

let app: INestApplication<App>;
beforeAll(async () => {
  const module = await Test.createTestingModule({
    imports: [FakeIncidentsModule, HttpModule],
    controllers: [FailingController],
  }).compile();
  app = module.createNestApplication<INestApplication<App>>({ logger: false });
  await app.init();
});
afterAll(() => app.close());
beforeEach(() => {
  report.mockClear();
});
const ask = (name: string) => request(app.getHttpServer()).get(`/orders/${name}?token=secret`);

it('tells the shop about a failure and gives the person a reference to quote, not the cause', async () => {
  const answer = await ask('crash');
  expect(answer.status).toBe(500);
  expect(answer.body).toEqual({
    error: 'Something went wrong. Please try again.',
    code: 'internal',
    reference: 'K7M2QX',
  });
  expect(report).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ source: 'api', where: 'GET /orders/crash', message: 'x is undefined', status: 500 }),
  );
});

it('refuses a text that the database cannot keep', async () => {
  expect((await ask('text')).status).toBe(400);
  expect(report).not.toHaveBeenCalled();
});

it('reports a service of others that is down', async () => {
  expect((await ask('provider')).body).toMatchObject({ code: 'unavailable', reference: 'K7M2QX' });
  expect(report).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ code: 'PAYOS_DOWN', status: 503 }));
});

it.each(['conflict', 'health'])('does not report what is no failure of a request: %s', async (name) => {
  expect((await ask(name)).body).not.toHaveProperty('reference');
  expect(report).not.toHaveBeenCalled();
});
