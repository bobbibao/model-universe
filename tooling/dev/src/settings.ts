import { createHash } from 'node:crypto';
import path from 'node:path';

export const ROOT = path.resolve(import.meta.dirname, '../../..');

/** One block, so that a shop on the usual ports of PostgreSQL, Redis or the api can run beside this one. */
export const PORTS = {
  storefront: 6050,
  admin: 6051,
  api: 6052,
  worker: 6053,
  postgres: 6054,
  redis: 6055,
  files: 6056,
  agent: 6057,
  /** The models on Google Colab. */
  models: 6058,
} as const;

/** The server of `compose.yaml`; everything in it is made up. */
export const DOCKER_SERVER = `postgres://mu:dev@localhost:${PORTS.postgres}`;
export const DOCKER_DATABASE_URL = `${DOCKER_SERVER}/model_universe`;
export const SHOP_URL = `http://localhost:${PORTS.storefront}`;
export const ADMIN_URL = `http://localhost:${PORTS.admin}/admin/`;

export const ADMIN_ACCOUNT = { email: 'admin@dev.example', password: 'Dev-admin-password' } as const;
export const CUSTOMER_ACCOUNT = { email: 'customer1@example.com', password: 'Customer@123' } as const;

/** Only a shop on this machine is locked with it. */
const KEY = Buffer.from('development-only-not-a-secret-key').subarray(0, 32).toString('base64');

/** Redis keeps the jobs of each database apart. */
export const redisNumberOf = (databaseUrl: string): number => {
  if (databaseUrl === DOCKER_DATABASE_URL) return 0;
  const { host, pathname } = new URL(databaseUrl);
  return 1 + (createHash('sha256').update(`${host}${pathname}`).digest().readUInt8() % 15);
};

/** Where the files are. */
export const fileSettings = {
  R2_ENDPOINT: `http://localhost:${PORTS.files}`,
  R2_PRIVATE_BUCKET: 'mu-private',
  R2_PRIVATE_ACCESS_KEY_ID: 'dev',
  R2_PRIVATE_SECRET_ACCESS_KEY: 'dev-secret',
  R2_PUBLIC_BUCKET: 'mu-media',
  R2_PUBLIC_ACCESS_KEY_ID: 'dev',
  R2_PUBLIC_SECRET_ACCESS_KEY: 'dev-secret',
  MEDIA_PUBLIC_URL: `http://localhost:${PORTS.files}/mu-media`,
} as const;

/** What the Agent Server and the api know of each other. */
export const AGENT_SETTINGS = {
  AGENT_API_TOKEN: 'development-only-agent-token',
  AGENT_ACTOR_SECRET: 'development-only-actor-secret-of-the-agent',
  AGENT_APPROVAL_SECRET: 'development-only-approval-secret-of-the-agent',
} as const;

/**
 * The settings of the api, the worker and both sites. Without keys of mail, payments, carriers and chat the shop reaches
 * nobody; whoever wants to try one sets it in the environment, which goes first.
 */
export const appSettings = (databaseUrl: string, hasAssistant = false): NodeJS.ProcessEnv => ({
  LOG_LEVEL: 'warn',
  ADMIN_EMAIL: ADMIN_ACCOUNT.email,
  SECOND_FACTOR_KEY: KEY,
  CART_QUOTE_KEY: KEY,
  CONNECTIONS_KEY: KEY,
  SHOP_BANK_NAME: 'Ngân hàng thử',
  SHOP_BANK_ACCOUNT: '000000000000',
  SHOP_BANK_HOLDER: 'MODEL UNIVERSE THU',
  ...fileSettings,
  ...process.env,
  NODE_ENV: 'development',
  DATABASE_URL: databaseUrl,
  REDIS_URL: `redis://localhost:${PORTS.redis}/${redisNumberOf(databaseUrl)}`,
  PORT: String(PORTS.api),
  WORKER_HEALTH_PORT: String(PORTS.worker),
  SHOP_PUBLIC_URL: SHOP_URL,
  SHOP_API_URL: `http://localhost:${PORTS.api}`,
  ...(hasAssistant && { ...AGENT_SETTINGS, AGENT_SERVER_URL: `http://localhost:${PORTS.agent}` }),
  SHOP_HAS_ASSISTANT: String(hasAssistant),
});
