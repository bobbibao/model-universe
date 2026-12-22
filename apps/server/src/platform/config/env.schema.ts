import { z } from 'zod';

const port = z.coerce.number().int().min(1).max(65_535);
const isTrue = z.stringbool().default(false);
/** Compose passes an unset variable as an empty string. */
const optionalSecret = z
  .string()
  .trim()
  .transform((value) => value || undefined)
  .optional();

/** Every environment variable the server reads. A missing or wrong value stops the process at startup. */
export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
    PORT: port.default(3000),
    WORKER_HEALTH_PORT: port.default(3001),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
    REDIS_URL: z.url({ protocol: /^rediss?$/ }),
    /** Test copies of the shop set this: no schedules and no event delivery. */
    DISABLE_BACKGROUND_JOBS: isTrue,
    /** Where customers return after paying, without a trailing slash. */
    SHOP_PUBLIC_URL: z.url({ protocol: /^https?$/ }).transform((url) => url.replace(/\/+$/, '')),
    PAYOS_CLIENT_ID: optionalSecret,
    PAYOS_API_KEY: optionalSecret,
    PAYOS_CHECKSUM_KEY: optionalSecret,
    /** How long a payment QR stays valid: the checkout countdown. */
    PAYOS_LINK_MINUTES: z.coerce.number().int().min(5).max(1440).default(30),
    /** Shared with the optional bank adapter that confirms refunds. */
    BANK_EVENT_SIGNING_SECRET: optionalSecret.refine((secret) => secret === undefined || secret.length >= 32, {
      error: 'Use at least 32 characters.',
    }),
  })
  .refine((env) => new Set([env.PAYOS_CLIENT_ID, env.PAYOS_API_KEY, env.PAYOS_CHECKSUM_KEY].map(Boolean)).size === 1, {
    error: 'Set all three PAYOS_* credentials, or none to keep the manual bank transfer.',
    path: ['PAYOS_CLIENT_ID'],
  });

export type Env = z.infer<typeof envSchema>;
