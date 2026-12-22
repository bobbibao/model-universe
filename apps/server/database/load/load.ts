import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { envSchema } from '../../src/platform/config/env.schema.js';
import { loadDatabaseUrl } from '../../src/platform/config/load-database-url.js';
import { loadShop } from './load-shop.js';
import { toMarkdown } from './report.js';

// node dist/database/load/load.js --source "$SOURCE_DATABASE_URL" [--replace] [--report <directory>]
const { values } = parseArgs({
  options: {
    source: { type: 'string' },
    replace: { type: 'boolean', default: false },
    report: { type: 'string', default: join(import.meta.dirname, '../../../../../.artifacts/load') },
  },
});

try {
  const report = await loadShop({
    sourceUrl: envSchema.shape.DATABASE_URL.parse(values.source),
    targetUrl: loadDatabaseUrl(),
    shouldReplace: values.replace,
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
