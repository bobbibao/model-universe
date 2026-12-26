/**
 * Starts today's shop on a fresh, disposable database, with every outside service replaced by a local fake:
 *
 *   ACCEPTANCE_DATABASE_URL=postgres://postgres@localhost:5432/acceptance_test pnpm shop [--real-time]
 *
 * The database is dropped and created again, so its name must end in `_test`. Needs `yarn build` in apps/web-ecommerce.
 */
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { disposableDatabase } from './disposable-database.ts';
import { FakePayos } from './fake-payos.ts';
import { APP_DIR, PAYOS_CHECKSUM_KEY, RECORDED_AT, seedEnvironment, shopEnvironment } from './environment.ts';
import { openMailbox } from './open-mailbox.ts';
import { createOutsideWorld } from './outside-world.ts';

const port = Number(process.env.PORT ?? 6150);
const outsidePort = port + 1;
const mailPort = port + 2;
const today = process.argv.includes('--real-time') ? new Date() : RECORDED_AT;
const clockOffsetMs = today === RECORDED_AT ? RECORDED_AT.getTime() - Date.now() : 0;
const workDir = mkdtempSync(path.join(tmpdir(), 'mu-acceptance-'));

const { url: databaseUrl, name: database, psql } = disposableDatabase();
// The shop also asks the database for the time, so its clock moves with the shop's.
psql(
  database,
  'CREATE SCHEMA acceptance_clock',
  `CREATE FUNCTION acceptance_clock.now() RETURNS timestamptz STABLE LANGUAGE sql
     AS $$ SELECT pg_catalog.now() + ${clockOffsetMs} * interval '1 millisecond' $$`,
  `ALTER DATABASE ${database} SET search_path = public, acceptance_clock, pg_catalog`,
);

const mailbox = openMailbox(workDir, mailPort);
createOutsideWorld(new FakePayos(PAYOS_CHECKSUM_KEY), mailbox).listen(outsidePort, '127.0.0.1');

const env = shopEnvironment({ databaseUrl, port, outsidePort, mailPort, workDir, clockOffsetMs });
const run = (script: string, extra: Record<string, string>) =>
  spawn(process.env.SHOP_NODE ?? process.execPath, [path.join('dist/.next', script)], {
    cwd: APP_DIR,
    env: { ...env, ...extra },
    stdio: 'inherit',
  });
run('scripts/seed.js', seedEnvironment(today)).once('exit', (code) => {
  if (code !== 0) process.exit(code ?? 1);
  // CURRENT_TIMESTAMP is SQL syntax, not a function of the schema above, so what the migrations wrote with it is moved.
  psql(
    database,
    `BEGIN; SET LOCAL session_replication_role = replica;
     UPDATE commerce_policy SET "createdAt" = now(); COMMIT`,
    'ALTER TABLE commerce_notification ALTER COLUMN "availableAt" SET DEFAULT now()',
    'ALTER TABLE notification_delivery ALTER COLUMN "scheduledAt" SET DEFAULT now()',
  );
  const shop = run('server.js', {});
  shop.once('exit', (status) => process.exit(status ?? 1));
  for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => shop.kill(signal));
});
