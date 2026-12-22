import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';

const SAFE_REQUEST_ID = /^[\w.-]{8,128}$/;

/** The caller's `X-Request-Id` when it is safe to log and return, else a new one; the same for the whole request. */
export const requestIdOf = (request: IncomingMessage): string => {
  if (typeof request.id === 'string') return request.id;
  const given = request.headers['x-request-id'];
  const requestId = typeof given === 'string' && SAFE_REQUEST_ID.test(given) ? given : randomUUID();
  request.id = requestId;
  return requestId;
};
