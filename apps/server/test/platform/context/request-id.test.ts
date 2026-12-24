import { IncomingMessage } from 'node:http';
import { Socket } from 'node:net';
import { expect, it } from 'vitest';
import { requestIdOf } from '#platform/context/request-id.js';

const requestWith = (requestId?: string) => {
  const request = new IncomingMessage(new Socket());
  if (requestId !== undefined) request.headers['x-request-id'] = requestId;
  return request;
};

it('keeps a safe id of the caller', () => {
  expect(requestIdOf(requestWith('order-page_1.2'))).toBe('order-page_1.2');
});

it.each([undefined, '', 'short', 'line\nbreak-in-id', 'x'.repeat(129)])('replaces %j with a new id', (given) => {
  expect(requestIdOf(requestWith(given))).toMatch(/^[\da-f-]{36}$/);
});

it('is the same for the whole request', () => {
  const request = requestWith();
  expect(requestIdOf(request)).toBe(requestIdOf(request));
});
