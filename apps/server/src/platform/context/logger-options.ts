import type { IncomingMessage } from 'node:http';
import type { ClsService } from 'nestjs-cls';
import type { Options } from 'pino-http';
import type { Env } from '../config/env.schema.js';
import { requestIdOf } from './request-id.js';

const SENSITIVE_KEYS = [
  'authorization',
  'cookie',
  '["set-cookie"]',
  'password',
  'token',
  'accessToken',
  'refreshToken',
  'secret',
  'apiKey',
  'checksumKey',
  'signature',
  'phone',
  'buyerPhone',
  'email',
  'buyerEmail',
  'address',
  'street',
  'accountNumber',
  'accountName',
  'counterAccountNumber',
  'counterAccountName',
  // Of database errors, which quote the row.
  'detail',
  'sql',
  'parameters',
];
const at = (prefix: string) => SENSITIVE_KEYS.map((key) => (key.startsWith('[') ? prefix + key : `${prefix}.${key}`));

/** Redacted in the object given to the logger and in objects up to two levels inside it. */
const REDACTED_PATHS = [...SENSITIVE_KEYS, ...at('*'), ...at('*.*')];

/** Every line of a request names its id, method and path, never its body, headers or query string. */
export const loggerOptions = (level: Env['LOG_LEVEL'], cls: ClsService): Options => ({
  level,
  redact: REDACTED_PATHS,
  genReqId: requestIdOf,
  mixin: () => (cls.isActive() ? { requestId: cls.getId() } : {}),
  autoLogging: { ignore: (request: IncomingMessage) => request.url?.startsWith('/api/health/') ?? false },
  serializers: {
    req: ({ method, url }: { method: string; url: string }) => ({ method, path: url.split('?')[0] }),
    res: ({ statusCode }: { statusCode: number }) => ({ statusCode }),
  },
});
