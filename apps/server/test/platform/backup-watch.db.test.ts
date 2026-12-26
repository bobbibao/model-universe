import type { TestingModule } from '@nestjs/testing';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { startWorker } from '../support/test-apps.js';

let worker: TestingModule;
let sequelize: Sequelize;
beforeEach(() => {
  vi.stubEnv('DISABLE_BACKGROUND_JOBS', 'true');
  vi.stubEnv('WORKER_HEALTH_PORT', '21119');
});
afterEach(async () => {
  await worker.close();
  vi.unstubAllEnvs();
  vi.resetModules();
});

const start = async (hasBackups: string) => {
  vi.stubEnv('HAS_BACKUPS', hasBackups);
  worker = await startWorker();
  sequelize = worker.get(Sequelize);
  const { BackupWatchService } = await import('../../src/worker/backup-watch.service.js');
  return worker.get(BackupWatchService);
};
const saved = (hoursAgo: number) =>
  sequelize.query(
    `INSERT INTO platform.backup_run (name, size_bytes, sha256, finished_at)
     VALUES ('backup-' || :hoursAgo, 5, 'x', now() - make_interval(hours => :hoursAgo))`,
    { replacements: { hoursAgo } },
  );
const incidents = async () => {
  const rows = await sequelize.query<{ status: string; told: number; detail: string }>(
    `SELECT g.status, (SELECT count(*)::int FROM outbox.messages WHERE topic = 'audit.IncidentReported.v1') AS told,
            (SELECT details->>'detail' FROM audit.incident ORDER BY id DESC LIMIT 1) AS detail
       FROM audit.incident_group g`,
    { type: QueryTypes.SELECT },
  );
  return rows;
};

it('says nothing where backups are not set up', async () => {
  const watch = await start('');
  await watch.check();
  expect(await incidents()).toEqual([]);
});

it('tells once that no backup came for 26 hours, and again only after there was one', async () => {
  const watch = await start('true');
  await watch.check();
  expect(await incidents()).toEqual([{ status: 'open', told: 1, detail: 'Chưa có bản nào.' }]);
  await saved(27);
  await watch.check();
  expect(await incidents()).toEqual([{ status: 'open', told: 1, detail: 'Chưa có bản nào.' }]);

  await saved(25);
  await watch.check();
  expect(await incidents()).toMatchObject([{ status: 'resolved', told: 1 }]);
  await sequelize.query(`UPDATE platform.backup_run SET finished_at = finished_at - interval '2 hours'`);
  await watch.check();
  expect(await incidents()).toEqual([{ status: 'open', told: 2, detail: 'Bản cuối: backup-25' }]);
});
