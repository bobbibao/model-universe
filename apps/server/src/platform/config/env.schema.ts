import { z } from 'zod';

const port = z.coerce.number().int().min(1).max(65_535);
const isTrue = z.stringbool().default(false);
/** Compose sets it from another variable, and passes an empty string without that one. */
const isGiven = z.union([z.literal('').transform(() => false), z.stringbool()]).default(false);
const areAllOrNone = (values: readonly unknown[]): boolean => new Set(values.map(Boolean)).size === 1;
/** Compose passes an unset variable as an empty string. */
const optionalSecret = z
  .string()
  .trim()
  .transform((value) => value || undefined)
  .optional();
const optionalText = optionalSecret;
/** Whether an account for marketing is simulated; the real shop ignores it and uses the accounts it has keys for. */
const marketingMode = z
  .union([z.literal('').transform(() => 'fake' as const), z.enum(['fake', 'live'])])
  .default('fake');
const optionalKey = optionalSecret.refine((key) => key === undefined || Buffer.from(key, 'base64').length === 32, {
  error: 'Use 32 random bytes in base64.',
});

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
    /** The databases are saved every night (infra/backup), so a night without a backup is a problem. */
    HAS_BACKUPS: isGiven,
    /** Where customers return after paying, without a trailing slash. */
    SHOP_PUBLIC_URL: z.url({ protocol: /^https?$/ }).transform((url) => url.replace(/\/+$/, '')),
    /** Where the admin site is when it has a host of its own; the shop then has no `/admin`. Empty: at `/admin` of the shop. */
    ADMIN_PUBLIC_URL: optionalUrl,
    /** The owner: the admin account with every scope, who gives scopes to the other admins. */
    ADMIN_EMAIL: optionalSecret.transform((email) => email?.toLowerCase()),
    /** The account that receives transfers people make by hand; without all three the shop sends it itself. */
    SHOP_BANK_NAME: optionalText,
    SHOP_BANK_ACCOUNT: optionalText,
    SHOP_BANK_HOLDER: optionalText,
    /** Of the owner's account in a new installation; read only while there is no admin. */
    ADMIN_PASSWORD: optionalSecret,
    /** Encrypts the secrets of the authenticator apps; without it nobody signs in at the admin site. */
    SECOND_FACTOR_KEY: optionalKey,
    /** Signs the quotes of carts; without it a restart ends the quotes customers hold. */
    CART_QUOTE_KEY: optionalKey,
    /** Signs the cookies while an admin connects an application (Claude, ChatGPT); without it nobody can. */
    CONNECTIONS_KEY: optionalKey,
    /** How long entering the password again allows what asks for it. */
    STEP_UP_MAX_AGE_SECONDS: z.coerce.number().int().min(1).max(3600).default(300),
    /** The mail server; without one no email is sent. */
    SMTP_HOST: optionalSecret,
    SMTP_PORT: port.default(587),
    SMTP_USER: optionalSecret,
    SMTP_PASS: optionalSecret,
    SMTP_FROM: optionalSecret,
    SMTP_REPLY_TO: optionalSecret,
    /** A mailbox of its own for the emails about orders; without it they come from the one above. */
    SMTP_FROM_ORDERS: optionalSecret,
    SMTP_ORDERS_USER: optionalSecret,
    SMTP_ORDERS_PASS: optionalSecret,
    /** The shop's bot. A group of staff follows a topic after somebody writes `/ketnoi <topic>` in it. */
    TELEGRAM_BOT_TOKEN: optionalSecret,
    /** Set a group by hand: for everything, or for one topic. */
    TELEGRAM_CHAT_ID: optionalSecret,
    TELEGRAM_CHAT_ORDERS: optionalSecret,
    TELEGRAM_CHAT_SHIPPING: optionalSecret,
    TELEGRAM_CHAT_PAYMENTS: optionalSecret,
    TELEGRAM_CHAT_REQUESTS: optionalSecret,
    TELEGRAM_CHAT_SYSTEM: optionalSecret,
    /** Web Push, from `web-push generate-vapid-keys`; new keys silence every browser until it subscribes again. */
    VAPID_PUBLIC_KEY: optionalSecret,
    VAPID_PRIVATE_KEY: optionalSecret,
    /** The OAuth client for signing in with Google; its callback is `<SHOP_PUBLIC_URL>/api/auth/google/callback`. */
    GOOGLE_CLIENT_ID: optionalSecret,
    GOOGLE_CLIENT_SECRET: optionalSecret,
    PAYOS_CLIENT_ID: optionalSecret,
    PAYOS_API_KEY: optionalSecret,
    PAYOS_CHECKSUM_KEY: optionalSecret,
    /** How long a payment QR stays valid: the checkout countdown. */
    PAYOS_LINK_MINUTES: z.coerce.number().int().min(5).max(1440).default(30),
    /** How long an order waits for a transfer made by hand. */
    ORDER_PAYMENT_HOURS: z.coerce.number().int().min(1).max(72).default(24),
    /** The most a courier collects on delivery; the customer pays the rest upfront. */
    SHIPPING_COD_LIMIT_VND: z.coerce.number().int().min(1).default(50_000_000),
    /** The API token of the shop's SuperAI account. Without it fees are estimated and no courier can be booked. */
    SUPERAI_TOKEN: optionalSecret,
    /** Of the account before this one, for as long as its parcels are under way. */
    SUPERAI_PREVIOUS_TOKEN: optionalSecret,
    /** A secret in the address where SuperAI reports the parcels; without it nobody can call there. */
    SUPERAI_WEBHOOK_TOKEN: optionalSecret,
    /** `simulate`: waybills get made-up codes, because SuperAI has no sandbox and `live` books real couriers. */
    SUPERAI_ORDER_MODE: z.enum(['live', 'simulate']).default('simulate'),
    /** Address search by Openmap.vn; without it Photon answers, which needs no key. */
    OPENMAP_API_KEY: optionalSecret,
    /** The browser sees this one, so limit it to the shop's address at Openmap. */
    OPENMAP_MAP_KEY: optionalSecret,
    /** The public Photon, or a copy hosted by the shop. */
    GEOCODER_URL: optionalUrl.transform((url) => url ?? 'https://photon.komoot.io'),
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
    /** The Facebook Page the shop posts on. */
    FACEBOOK_PAGE_MODE: marketingMode,
    FACEBOOK_PAGE_ID: optionalSecret,
    FACEBOOK_PAGE_ACCESS_TOKEN: optionalSecret,
    META_GRAPH_API_VERSION: optionalText.transform((version) => version ?? 'v24.0'),
    /** Ads on Facebook and Instagram, in the name of the same Page. */
    META_ADS_MODE: marketingMode,
    META_ACCESS_TOKEN: optionalSecret,
    META_AD_ACCOUNT_ID: optionalSecret,
    /** The pixels are only for ads that look for buyers. */
    META_PIXEL_ID: optionalSecret,
    GOOGLE_ADS_MODE: marketingMode,
    GOOGLE_ADS_CLIENT_ID: optionalSecret,
    GOOGLE_ADS_CLIENT_SECRET: optionalSecret,
    GOOGLE_ADS_DEVELOPER_TOKEN: optionalSecret,
    GOOGLE_ADS_REFRESH_TOKEN: optionalSecret,
    GOOGLE_ADS_CUSTOMER_ID: optionalSecret,
    GOOGLE_ADS_LOGIN_CUSTOMER_ID: optionalSecret,
    TIKTOK_ADS_MODE: marketingMode,
    TIKTOK_ACCESS_TOKEN: optionalSecret,
    TIKTOK_ADVERTISER_ID: optionalSecret,
    TIKTOK_IDENTITY_ID: optionalSecret,
    TIKTOK_PIXEL_ID: optionalSecret,
    /** Tells the ad platforms of a purchase from the server, with the pixels above and a key of its own for each. */
    CONVERSIONS_MODE: marketingMode,
    META_CAPI_TOKEN: optionalSecret,
    TIKTOK_EVENTS_TOKEN: optionalSecret,
    GOOGLE_ADS_CONVERSION_ACTION_ID: optionalSecret,
    /** What the shop agent sends with every write; without it the Agent API is off. */
    AGENT_API_TOKEN: optionalSecret,
    /** Signs what a person approved for the agent; without it only the low-risk modes of the owner let it act. */
    AGENT_APPROVAL_SECRET: optionalSecret,
    /** Where the shop agent runs, and what signs who talks to it; without both the admin site cannot talk to it. */
    AGENT_SERVER_URL: optionalUrl,
    AGENT_ACTOR_SECRET: optionalSecret,
  })
  .refine((env) => areAllOrNone([env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET]), {
    error: 'Set both GOOGLE_* credentials, or none to turn signing in with Google off.',
    path: ['GOOGLE_CLIENT_ID'],
  })
  .refine((env) => areAllOrNone([env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY]), {
    error: 'Set both VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY, or none to keep Web Push off.',
    path: ['VAPID_PUBLIC_KEY'],
  })
  .refine((env) => areAllOrNone([env.AGENT_SERVER_URL, env.AGENT_ACTOR_SECRET]), {
    error: 'Set both AGENT_SERVER_URL and AGENT_ACTOR_SECRET, or none.',
    path: ['AGENT_SERVER_URL'],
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

/** The same, with what follows from another variable. */
export const configSchema = envSchema.transform((env) => ({
  ...env,
  ADMIN_PUBLIC_URL: env.ADMIN_PUBLIC_URL ?? env.SHOP_PUBLIC_URL,
}));

export type Env = z.infer<typeof configSchema>;
