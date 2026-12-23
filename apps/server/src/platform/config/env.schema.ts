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
const optionalText = optionalSecret;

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
    /** The account that receives transfers people make by hand; without all three the shop sends it itself. */
    SHOP_BANK_NAME: optionalText,
    SHOP_BANK_ACCOUNT: optionalText,
    SHOP_BANK_HOLDER: optionalText,
    /** The folder the web server publishes under `/uploads`; without it nobody can upload pictures. */
    UPLOAD_DIR: optionalText,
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
  })
  .refine((env) => areAllOrNone([env.SHOP_BANK_NAME, env.SHOP_BANK_ACCOUNT, env.SHOP_BANK_HOLDER]), {
    error: 'Set all three SHOP_BANK_* values, or none.',
    path: ['SHOP_BANK_NAME'],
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
  );

export type Env = z.infer<typeof envSchema>;
