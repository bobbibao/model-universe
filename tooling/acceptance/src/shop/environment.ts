import path from 'node:path';

const APPS_DIR = path.resolve(import.meta.dirname, '../../../../apps');
export const SERVER_DIR = path.join(APPS_DIR, 'server');
export const ADMIN_DIR = path.join(APPS_DIR, 'admin');
export const STOREFRONT_DIR = path.join(APPS_DIR, 'storefront');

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
