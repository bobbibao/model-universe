import { randomUUID } from 'node:crypto';
import { Redis } from 'ioredis';
import { Sequelize } from 'sequelize';
import { inject } from 'vitest';
import { TEMPLATE_DATABASE } from './containers.global.js';

/** A migrated, empty database of this test file. */
export const createDatabase = async (): Promise<string> => {
  const name = `test_${randomUUID().replaceAll('-', '')}`;
  const sequelize = new Sequelize(inject('databaseUrl'), { logging: false });
  await sequelize.query(`CREATE DATABASE ${name} TEMPLATE ${TEMPLATE_DATABASE}`);
  await sequelize.close();
  const url = new URL(inject('databaseUrl'));
  url.pathname = name;
  return url.href;
};

/** An empty Redis database of this test file; number 0 only counts them. */
const createRedisDatabase = async (): Promise<string> => {
  const redis = new Redis(inject('redisUrl'));
  const index = await redis.incr('test-files');
  await redis.quit();
  return new URL(`/${index}`, inject('redisUrl')).href;
};

let environment: Promise<void> | undefined;

/**
 * Gives the test file its own database and Redis database. The configuration is read when `AppConfigModule` is first
 * imported, so the helpers of `test-apps.ts` call this before they import a module of the server.
 */
export const prepareEnvironment = (): Promise<void> => {
  environment ??= (async () => {
    const [databaseUrl, redisUrl] = await Promise.all([createDatabase(), createRedisDatabase()]);
    Object.assign(process.env, {
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      SHOP_PUBLIC_URL: 'https://shop.example',
      DATABASE_URL: databaseUrl,
      REDIS_URL: redisUrl,
      // Variables a test file set itself win.
      ...process.env,
    });
  })();
  return environment;
};
