import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { RedisContainer } from '@testcontainers/redis';
import { Sequelize } from 'sequelize';
import type { TestProject } from 'vitest/node';
// Relative: a global setup resolves `#database/...` to the last build in `dist`, not to the source.
import { createMigrator } from '../../src/database/migrator.js';

declare module 'vitest' {
  // eslint-disable-next-line @typescript-eslint/naming-convention -- Vitest's own interface, extended here.
  interface ProvidedContext {
    databaseUrl: string;
    redisUrl: string;
  }
}

/** Never connected to, because PostgreSQL copies only a database nobody uses. */
export const TEMPLATE_DATABASE = 'migrated_template';

/** One migrated PostgreSQL and one Redis for the whole run, removed at its end. */
export const setup = async (project: TestProject) => {
  const [postgres, redis] = await Promise.all([
    new PostgreSqlContainer('pgvector/pgvector:pg18').start(),
    new RedisContainer('redis:8-alpine').withCommand(['redis-server', '--databases', '1000']).start(),
  ]);
  const databaseUrl = postgres.getConnectionUri();
  const sequelize = new Sequelize(databaseUrl, { logging: false });
  await createMigrator(sequelize).up();
  await sequelize.close();
  await postgres.exec([
    'createdb',
    `--username=${postgres.getUsername()}`,
    `--template=${postgres.getDatabase()}`,
    TEMPLATE_DATABASE,
  ]);
  project.provide('databaseUrl', databaseUrl);
  project.provide('redisUrl', redis.getConnectionUrl());
  return async () => {
    await Promise.all([postgres.stop(), redis.stop()]);
  };
};
