import { Sequelize } from 'sequelize';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import type { ICheck } from '../../../src/check-setup/check.js';
import { backupCheck, databaseCheck } from '../../../src/check-setup/checks/database.check.js';
import { redisCheck } from '../../../src/check-setup/checks/redis.check.js';
import { runChecks } from '../../../src/check-setup/run-checks.js';
import { readSettings } from '#platform/config/read-settings.js';
import { createDatabase } from '#test/support/test-environment.js';

let url: string;
let sequelize: Sequelize;
beforeAll(async () => {
  url = await createDatabase();
  sequelize = new Sequelize(url, { logging: false });
});
afterAll(() => sequelize.close());

const look = async (check: ICheck, variables: NodeJS.ProcessEnv = {}): Promise<string> => {
  const lines: string[] = [];
  const reading = readSettings({ DATABASE_URL: url, REDIS_URL: inject('redisUrl'), ...variables });
  await runChecks([check], reading, (line) => lines.push(line));
  return lines[0]!;
};
const withPassword = (address: string) => {
  const wrong = new URL(address);
  wrong.password = 'not-the-password';
  return wrong.href;
};

it('knows whether every migration is applied', async () => {
  expect(await look(databaseCheck)).toMatch(/^ĐẠT /);
  await sequelize.query(
    'DELETE FROM public.schema_migration WHERE name = (SELECT max(name) FROM public.schema_migration)',
  );
  expect(await look(databaseCheck)).toMatch(/^LỖI .*thiếu 1 bước.*migrate/);
});

it('creates nothing in an empty database', async () => {
  await sequelize.query('CREATE DATABASE empty_shop');
  const empty = new URL(url);
  empty.pathname = 'empty_shop';
  expect(await look(databaseCheck, { DATABASE_URL: empty.href })).toMatch(/^LỖI .*Chưa có bảng nào/);
  const database = new Sequelize(empty.href, { logging: false });
  expect(await database.getQueryInterface().showAllTables()).toEqual([]);
  await database.close();
});

it('tells the last backup, or that there is none yet', async () => {
  expect(await look(backupCheck)).toMatch(/^BỎ TRỐNG /);
  expect(await look(backupCheck, { HAS_BACKUPS: 'true' })).toMatch(/^LƯU Ý .*chưa có bản/);
  await sequelize.query(
    `INSERT INTO platform.backup_run (name, size_bytes, sha256, finished_at) VALUES ('daily/2026-12-24', 1, '-', now())`,
  );
  expect(await look(backupCheck, { HAS_BACKUPS: 'true' })).toMatch(/^ĐẠT .*daily\/2026-12-24/);
});

it('says why PostgreSQL or Redis refuses, without the password', async () => {
  const database = await look(databaseCheck, { DATABASE_URL: withPassword(url) });
  expect(database).toMatch(/^LỖI .*password authentication failed/);
  expect(await look(redisCheck)).toMatch(/^ĐẠT /);
  const redis = await look(redisCheck, { REDIS_URL: 'redis://:not-the-password@127.0.0.1:1' });
  expect(redis).toMatch(/^LỖI .*ECONNREFUSED/);
  expect(database + redis).not.toContain('not-the-password');
});
