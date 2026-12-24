import { Sequelize } from 'sequelize';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { createMigrator } from '#database/migrator.js';

let sequelize: Sequelize;
beforeAll(() => {
  sequelize = new Sequelize(inject('databaseUrl'), { logging: false });
});
afterAll(() => sequelize.close());

it('applies every migration once', async () => {
  // The global setup already migrated this database.
  expect(await createMigrator(sequelize).pending()).toEqual([]);
  expect((await createMigrator(sequelize).executed()).map(({ name }) => name)).toContain('0001-extensions');
});

it('can run every migration again without an error', async () => {
  await sequelize.query('TRUNCATE schema_migration');
  await expect(createMigrator(sequelize).up()).resolves.not.toEqual([]);
});
