import { z } from 'zod';

const port = z.coerce.number().int().min(1).max(65_535);
const isTrue = z.stringbool().default(false);
const areAllOrNone = (values: readonly unknown[]): boolean => new Set(values.map(Boolean)).size === 1;
/** Compose passes an unset variable as an empty string. */
const optionalSecret = z
  .string()
  .trim()
  .transform((value) => value || undefined)
  .optional();

/** Without a trailing slash; Compose passes an unset variable as an empty string. */
const optionalUrl = z
  .union([z.literal('').transform(() => undefined), z.url({ protocol: /^https?$/ })])
  .transform((url) => url?.replace(/\/+$/, ''))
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
    /** The owner: the admin account with every scope, who gives scopes to the other admins. */
    ADMIN_EMAIL: optionalSecret.transform((email) => email?.toLowerCase()),
    PAYOS_CLIENT_ID: optionalSecret,
    PAYOS_API_KEY: optionalSecret,
    PAYOS_CHECKSUM_KEY: optionalSecret,
    /** How long a payment QR stays valid: the checkout countdown. */
    PAYOS_LINK_MINUTES: z.coerce.number().int().min(5).max(1440).default(30),
    /** The payOS account that pays refunds; its keys are not those of the payment links. */
    PAYOS_PAYOUT_CLIENT_ID: optionalSecret,
    PAYOS_PAYOUT_API_KEY: optionalSecret,
    PAYOS_PAYOUT_CHECKSUM_KEY: optionalSecret,
    /** `manual`: the owner pays refunds in the bank app and confirms them; the server never sends money. */
    REFUND_PAYOUT_WAY: z.enum(['manual', 'payos']).default('manual'),
    /** Only for `payos`. Off, a person decides and sends every refund. */
    REFUND_TO_SOURCE_AUTO: isTrue,
    /** Shared with the optional bank adapter that confirms refunds. */
    BANK_EVENT_SIGNING_SECRET: optionalSecret.refine((secret) => secret === undefined || secret.length >= 32, {
      error: 'Use at least 32 characters.',
    }),
    /** Cloudflare R2: https://<account id>.r2.cloudflarestorage.com. Each bucket has a token of its own. */
    R2_ENDPOINT: optionalUrl,
    R2_PRIVATE_BUCKET: z.string().min(1).default('mu-private'),
    R2_PRIVATE_ACCESS_KEY_ID: optionalSecret,
    R2_PRIVATE_SECRET_ACCESS_KEY: optionalSecret,
    R2_PUBLIC_BUCKET: z.string().min(1).default('mu-media'),
    R2_PUBLIC_ACCESS_KEY_ID: optionalSecret,
    R2_PUBLIC_SECRET_ACCESS_KEY: optionalSecret,
    /** The host in front of the public bucket. */
    MEDIA_PUBLIC_URL: optionalUrl,
  })
  .refine((env) => areAllOrNone([env.PAYOS_CLIENT_ID, env.PAYOS_API_KEY, env.PAYOS_CHECKSUM_KEY]), {
    error: 'Set all three PAYOS_* credentials, or none to keep the manual bank transfer.',
    path: ['PAYOS_CLIENT_ID'],
  })
  .refine(
    (env) => areAllOrNone([env.PAYOS_PAYOUT_CLIENT_ID, env.PAYOS_PAYOUT_API_KEY, env.PAYOS_PAYOUT_CHECKSUM_KEY]),
    {
      error: 'Set all three PAYOS_PAYOUT_* credentials, or none to pay refunds by bank transfer.',
      path: ['PAYOS_PAYOUT_CLIENT_ID'],
    },
  )
  .refine(
    (env) =>
      areAllOrNone([
        env.R2_ENDPOINT,
        env.R2_PRIVATE_ACCESS_KEY_ID,
        env.R2_PRIVATE_SECRET_ACCESS_KEY,
        env.R2_PUBLIC_ACCESS_KEY_ID,
        env.R2_PUBLIC_SECRET_ACCESS_KEY,
        env.MEDIA_PUBLIC_URL,
      ]),
    {
      error: 'Set R2_ENDPOINT, the keys of both buckets and MEDIA_PUBLIC_URL, or none to run without file storage.',
      path: ['R2_ENDPOINT'],
    },
  );

export type Env = z.infer<typeof envSchema>;
