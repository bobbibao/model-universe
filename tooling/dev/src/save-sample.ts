/**
 * Writes `sample/shop.sql` again from the database of `pnpm dev`, for example after a change of its tables:
 *
 *   pnpm --filter @mu/dev save-sample
 *
 * Everybody can read this file, so work with made-up data only. It leaves out who signed in, what the agent did and
 * every message that was sent.
 */
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { composeArgs, StopError } from './commands.ts';
import { SAMPLE_FILE } from './sample-sql.ts';

const LEFT_OUT = [
  ...['public.*', 'audit.*', 'outbox.*', 'platform.*'],
  ...[
    'identity.session',
    'identity.second_factor',
    'identity.email_verification',
    'notifications.notification_delivery',
  ],
];
const dump = ['pg_dump', '--username=mu', '--dbname=model_universe', '--data-only', '--no-owner'];
const { status, stdout, stderr } = spawnSync(
  'docker',
  [
    ...[...composeArgs, 'exec', '-T', 'postgres', ...dump, '--column-inserts', '--rows-per-insert=500'],
    ...LEFT_OUT.map((table) => `--exclude-table-data=${table}`),
  ],
  { encoding: 'utf8', maxBuffer: 100_000_000 },
);
if (status !== 0) throw new StopError(stderr);

// Commands of `psql`, different every time.
const rows = stdout.replace(/^\\(un)?restrict .*\n/gm, '');
writeFileSync(
  SAMPLE_FILE,
  `-- The made-up shop of \`pnpm dev\` and of the staging machine. Written by src/save-sample.ts.\n-- Saved at ${new Date().toISOString()}\n${rows}`,
);
