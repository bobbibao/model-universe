import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { envSchema } from '#platform/config/env.schema.js';
import { loadDatabaseUrl } from '#platform/config/load-database-url.js';
import { loadShop } from './load-shop.js';
import { toMarkdown } from './report.js';

/*
 * The cutover, step by step. Rehearse steps 3 to 8 at least once with a fresh copy, on a machine without the keys of
 * mail, payOS, SuperAI, Facebook and Telegram: the worker sends what is still waiting to be sent.
 *
 *  1. Close the old shop: the maintenance page is up, then stop its server, so that no job and no webhook writes.
 *  2. Copy its database (`pg_dump -Fc`) and restore it beside the new one. Keep the dump and the volumes `uploads` and
 *     `private-evidence`: they are the way back and the archive.
 *  3. Create the new, empty database and run its migrations: `node dist/src/database/migrate.js`.
 *  4. Load, with DATABASE_URL set to the new database:
 *       node dist/src/database/load/load.js --source "$SOURCE_DATABASE_URL"
 *     It copies everything in one transaction and commits only when every check of its report is equal. Read the report:
 *     the warnings are what was already wrong in the old data. Again, for a newer copy: add `--replace`. It refuses once
 *     the new shop has written anything itself. The report counts the emails and Telegram messages the worker would still
 *     send; `--hold-messages` marks them as not sent instead, and staff can send each one again.
 *  5. Copy the files, with the R2_* values, MEDIA_PUBLIC_URL and SHOP_PUBLIC_URL of the new shop set:
 *       node dist/src/database/load/load-files.js --uploads <dir> --images <old app>/public/images --evidence <dir>
 *     It can run before the closing day as well: only new and changed files are sent again. After every load it has to
 *     run once more, because it also writes the new addresses into the rows.
 *  6. Money in the bank and in cash is not in the old database: post both as an entry against `opening_balance_equity`.
 *  7. Start the api without the worker, look at the shop and the admin site, and compare the open orders, holds, refunds
 *     and pawn loans with the report.
 *  8. Start the worker, then let the web addresses and webhooks point to the new shop. Until this step the way back is to
 *     start the old server again; after it, orders exist that the old shop does not know.
 *
 * Everybody signs in again: sessions of the old shop are not carried over, passwords are.
 */

// Options: --source <url> [--replace] [--hold-messages] [--report <directory>]
const { values } = parseArgs({
  options: {
    source: { type: 'string' },
    replace: { type: 'boolean', default: false },
    'hold-messages': { type: 'boolean', default: false },
    report: { type: 'string', default: join(import.meta.dirname, '../../../../../../.artifacts/load') },
  },
});

try {
  const report = await loadShop({
    sourceUrl: envSchema.shape.DATABASE_URL.parse(values.source),
    targetUrl: loadDatabaseUrl(),
    shouldReplace: values.replace,
    shouldHoldMessages: values['hold-messages'],
  });
  await mkdir(values.report, { recursive: true });
  const file = join(values.report, report.startedAt.replaceAll(':', '-'));
  await writeFile(`${file}.json`, JSON.stringify(report, null, 2));
  await writeFile(`${file}.md`, toMarkdown(report));
  process.stdout.write(`${report.isCommitted ? 'Loaded' : 'Checks differ, nothing loaded'}. Report: ${file}.md\n`);
  if (!report.isCommitted) process.exitCode = 1;
} catch (error) {
  // Only the message: PostgreSQL puts the values of the refused row, customer data included, in the other fields.
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
