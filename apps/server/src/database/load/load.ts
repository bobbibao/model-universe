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
 *     the warnings are what was already wrong in the old data. The stock gets its lots here too: stock-lots.ts.
 *     Again, for a newer copy: add `--replace`. It refuses once the new shop has written anything itself. The report
 *     counts the emails and Telegram messages the worker would still send; `--hold-messages` marks them as not sent
 *     instead, and staff can send each one again.
 *  5. Copy the files, with the R2_* values, MEDIA_PUBLIC_URL and SHOP_PUBLIC_URL of the new shop set:
 *       node dist/src/database/load/load-files.js --uploads <dir> --images <old app>/public/images --evidence <dir>
 *     It can run before the closing day as well: only new and changed files are sent again. After every load it has to
 *     run once more, because it also writes the new addresses into the rows.
 *  6. Keep the report: its lines `Open: ...` say what the shop owed to customers, partners and sellers on that day, and
 *     what pawn customers still owe. Money in the bank and in cash is not in the old database.
 *  7. Start the api without the worker, look at the shop and the admin site, and compare the open orders, holds, refunds
 *     and pawn loans with the report.
 *  8. Start the worker, then let the web addresses and webhooks point to the new shop. Until this step the way back is to
 *     start the old server again; after it, orders exist that the old shop does not know.
 *
 * infra/move.sh does steps 2 to 7 on one machine with a copy of the real shop, to look at it before the day.
 * infra/rehearse.sh does steps 2 to 5, 7 and 8 with a made-up shop. Seconds on a machine with local buckets, for 1,000
 * customers, 5,000 orders and 75 MB of pictures, and for ten times as much:
 *
 *     dump and restore 1 / 3, tables 2 / 2, load 3 / 20, files 5 / 27, start 18 / 18; in all about 30 / 70
 *
 * The files go to R2 over the internet, so they take as long as their size asks for. Copy them days before; on the day
 * only the new ones are sent.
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
