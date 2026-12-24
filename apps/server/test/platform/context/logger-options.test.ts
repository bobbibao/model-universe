import { Writable } from 'node:stream';
import type { ClsService } from 'nestjs-cls';
import { pino } from 'pino';
import { expect, it } from 'vitest';
import { loggerOptions } from '#platform/context/logger-options.js';

const logged = (entry: object): string => {
  let line = '';
  const target = new Writable({
    write(chunk: Buffer, _, done) {
      line += chunk.toString();
      done();
    },
  });
  const cls = { isActive: () => true, getId: () => 'request-1' } satisfies Partial<ClsService>;
  pino(loggerOptions('info', cls as ClsService), target).info(entry);
  return line;
};

it('writes the request id on every line', () => {
  expect(JSON.parse(logged({ msg: 'hello' }))).toMatchObject({ requestId: 'request-1', msg: 'hello' });
});

it.each([
  [{ password: 'secret-value' }],
  [{ params: { phone: 'secret-value' } }],
  [{ params: { customer: { email: 'secret-value', address: 'secret-value' } } }],
  [{ headers: { authorization: 'secret-value', cookie: 'secret-value', 'set-cookie': ['secret-value'] } }],
  [{ data: { accountNumber: 'secret-value', signature: 'secret-value', token: 'secret-value' } }],
  [{ error: { cause: { detail: 'Key (phone)=(secret-value) already exists.' } } }],
])('hides personal data and secrets in %o', (entry) => {
  expect(logged(entry)).not.toContain('secret-value');
});

it('logs a request without its query string and headers', () => {
  const req = { method: 'GET', url: '/api/v1/orders?phone=0901234567', headers: { host: 'shop.example' } };
  expect(JSON.parse(logged({ req }))).toMatchObject({ req: { method: 'GET', path: '/api/v1/orders' } });
  expect(logged({ req })).not.toMatch(/0901234567|shop\.example/);
});
