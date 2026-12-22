import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { Sequelize } from 'sequelize';
import type { TestProject } from 'vitest/node';
import { createMigrator } from '../../database/migrator.js';

declare module 'vitest' {
  // eslint-disable-next-line @typescript-eslint/naming-convention -- Vitest's own interface, extended here.
  interface ProvidedContext {
    databaseUrl: string;
  }
}

/** One migrated PostgreSQL for the whole run, removed at its end. */
export const setup = async (project: TestProject) => {
  const container = await new PostgreSqlContainer('pgvector/pgvector:pg18').start();
  const sequelize = new Sequelize(container.getConnectionUri(), { logging: false });
  await createMigrator(sequelize).up();
  await sequelize.close();
  project.provide('databaseUrl', container.getConnectionUri());
  return async () => {
    await container.stop();
  };
};
