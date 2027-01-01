import { readFileSync } from 'node:fs';
import path from 'node:path';

const APPS_DIR = path.resolve(import.meta.dirname, '../../../../apps');
export const APP_DIR = path.join(APPS_DIR, 'web-ecommerce');
export const SERVER_DIR = path.join(APPS_DIR, 'server');
export const ADMIN_DIR = path.join(APPS_DIR, 'admin');
export const STOREFRONT_DIR = path.join(APPS_DIR, 'storefront');

/** Every recording happens at this moment, so seeded orders, vouchers and "last 30 days" are the same on any day. */
export const RECORDED_AT = new Date('2026-12-15T03:00:00.000Z');

/** Accounts of a disposable shop; the customers and their password come from the shop's own development seed. */
export const ACCOUNTS = {
  admin: { email: 'admin@test.example', password: 'Test-admin-password' },
  customer: { email: 'customer1@example.com', password: 'Customer@123' },
  stranger: { email: 'customer2@example.com', password: 'Customer@123' },
  /** Customers of the seed that the first scenario turns into a second admin and an employee. */
  finance: { email: 'customer19@example.com', password: 'Customer@123' },
  staff: { email: 'customer20@example.com', password: 'Customer@123' },
} as const;

/** Made-up secrets of a shop that only exists during a test. */
const TEST_KEY = 'acceptance-only-not-a-secret-acceptance';
export const PAYOS_CHECKSUM_KEY = TEST_KEY;
export const BANK_SIGNING_SECRET = TEST_KEY;
export const AGENT_APPROVAL_SECRET = TEST_KEY;
export const AGENT_API_TOKEN = 'acceptance-agent-token';

interface IShopOptions {
  readonly databaseUrl: URL;
  readonly port: number;
  readonly outsidePort: number;
  readonly mailPort: number;
  readonly workDir: string;
  /** Milliseconds added to the shop's clock; 0 keeps the real time. */
  readonly clockOffsetMs: number;
}

/** Empty values for every setting the shop knows, so nothing from a developer's own `.env` gets in. */
const blankSettings = (): Record<string, string> =>
  Object.fromEntries(
    [...readFileSync(path.join(APP_DIR, '.env.example'), 'utf8').matchAll(/^#?\s*([A-Z][A-Z0-9_]+)=/gm)].map(
      ([, name]) => [name ?? '', ''],
    ),
  );

export const shopEnvironment = ({
  databaseUrl,
  port,
  outsidePort,
  mailPort,
  workDir,
  clockOffsetMs,
}: IShopOptions): Record<string, string> => {
  const outside = `http://127.0.0.1:${outsidePort}`;
  return {
    ...blankSettings(),
    PATH: process.env.PATH ?? '',
    HOME: workDir,
    NODE_ENV: 'production',
    NODE_OPTIONS: `--import ${import.meta.resolve('./preload.ts')}`,
    NODE_EXTRA_CA_CERTS: path.join(workDir, 'mail.crt'),
    ACCEPTANCE_CLOCK_OFFSET_MS: String(clockOffsetMs),
    PORT: String(port),
    HOST: '127.0.0.1',
    LOGGER: 'CONSOLE',
    LOG_LEVEL: 'warn',
    DB_HOST: databaseUrl.hostname,
    DB_PORT: databaseUrl.port || '5432',
    DB_USERNAME: decodeURIComponent(databaseUrl.username),
    DB_PASSWORD: decodeURIComponent(databaseUrl.password),
    DB_NAME: databaseUrl.pathname.slice(1),
    JWT_SECRET: TEST_KEY,
    JWT_EXPIRES_IN: '604800',
    COOKIE_SECURE: 'false',
    ADMIN_EMAIL: ACCOUNTS.admin.email,
    ADMIN_PASSWORD: ACCOUNTS.admin.password,
    SHOP_PUBLIC_URL: `http://localhost:${port}`,
    // Jobs run on a timer of their own; without them every answer depends only on the requests before it.
    DISABLE_BACKGROUND_JOBS: 'true',
    BANK_EVENT_SIGNING_SECRET: BANK_SIGNING_SECRET,
    AGENT_API_TOKEN,
    AGENT_ACTOR_SECRET: TEST_KEY,
    AGENT_APPROVAL_SECRET,
    ...payosEnvironment(outside),
    SUPERAI_BASE_URL: outside,
    SUPERAI_ORDER_MODE: 'simulate',
    SUPERAI_WEBHOOK_TOKEN: TEST_KEY,
    GEOCODER_PROVIDER: 'photon',
    GEOCODER_URL: `${outside}/map`,
    SHOP_BANK_NAME: 'Test Bank',
    SHOP_BANK_ACCOUNT: '000000000000',
    SHOP_BANK_HOLDER: 'MODEL UNIVERSE TEST',
    SMTP_HOST: 'localhost',
    SMTP_PORT: String(mailPort),
    SMTP_FROM: 'shop@test.example',
    FACEBOOK_PAGE_MODE: 'fake',
    META_ADS_MODE: 'fake',
    GOOGLE_ADS_MODE: 'fake',
    TIKTOK_ADS_MODE: 'fake',
    CONVERSIONS_MODE: 'fake',
    ZALO_MODE: 'off',
    UPLOAD_DIR: path.join(workDir, 'uploads'),
    PRIVATE_UPLOAD_DIR: path.join(workDir, 'private-uploads'),
  };
};

interface INewShopOptions {
  readonly databaseUrl: URL;
  readonly redisUrl: string;
  readonly publicUrl: string;
  readonly ports: Readonly<Record<'api' | 'worker' | 'mail' | 'outside', number>>;
  readonly workDir: string;
}

const payosEnvironment = (outside: string): Record<string, string> => ({
  PAYOS_CLIENT_ID: 'acceptance',
  PAYOS_API_KEY: 'acceptance',
  PAYOS_CHECKSUM_KEY,
  PAYOS_BASE_URL: outside,
});

/**
 * The api and the worker of the new server. A customer pays by a transfer of their own, or with `PAYMENTS=payos` by the
 * QR code of the fake payOS.
 */
export const newShopEnvironment = ({
  databaseUrl,
  redisUrl,
  publicUrl,
  ports,
  workDir,
}: INewShopOptions): Record<string, string> => {
  const outside = `http://localhost:${ports.outside}`;
  return {
    PATH: process.env.PATH ?? '',
    HOME: workDir,
    NODE_ENV: 'production',
    NODE_OPTIONS: `--import ${import.meta.resolve('./new-shop-preload.ts')}`,
    NODE_EXTRA_CA_CERTS: path.join(workDir, 'mail.crt'),
    ACCEPTANCE_OUTSIDE_URL: outside,
    LOG_LEVEL: 'error',
    PORT: String(ports.api),
    WORKER_HEALTH_PORT: String(ports.worker),
    DATABASE_URL: databaseUrl.href,
    REDIS_URL: redisUrl,
    SHOP_PUBLIC_URL: publicUrl,
    ADMIN_EMAIL: ACCOUNTS.admin.email,
    ADMIN_PASSWORD: ACCOUNTS.admin.password,
    SECOND_FACTOR_KEY: Buffer.from(TEST_KEY).subarray(0, 32).toString('base64'),
    CONNECTIONS_KEY: Buffer.from(TEST_KEY).subarray(0, 32).toString('base64'),
    SHOP_BANK_NAME: 'Test Bank',
    SHOP_BANK_ACCOUNT: '000000000000',
    SHOP_BANK_HOLDER: 'MODEL UNIVERSE TEST',
    SMTP_HOST: 'localhost',
    SMTP_PORT: String(ports.mail),
    SMTP_FROM: 'shop@test.example',
    GEOCODER_URL: `${outside}/map`,
    SUPERAI_TOKEN: TEST_KEY,
    R2_ENDPOINT: `${outside}/files`,
    R2_PRIVATE_ACCESS_KEY_ID: 'acceptance',
    R2_PRIVATE_SECRET_ACCESS_KEY: TEST_KEY,
    R2_PUBLIC_ACCESS_KEY_ID: 'acceptance',
    R2_PUBLIC_SECRET_ACCESS_KEY: TEST_KEY,
    MEDIA_PUBLIC_URL: `${outside}/files/mu-media`,
    FACEBOOK_PAGE_MODE: 'fake',
    META_ADS_MODE: 'fake',
    GOOGLE_ADS_MODE: 'fake',
    TIKTOK_ADS_MODE: 'fake',
    ...(process.env.PAYMENTS === 'payos' && payosEnvironment(outside)),
  };
};

/** The seed settings of the shop's database tests, at the recordings' date. */
export const seedEnvironment = (seedNow: Date): Record<string, string> => ({
  SEED_DATA: 'true',
  DROP_TABLES: 'true',
  SEED_PROFILE: 'development',
  STRICT_SEED: 'true',
  SEED_RANDOM_SEED: '7',
  SEED_PARTNERS: 'false',
  SEED_NOW: seedNow.toISOString(),
});
