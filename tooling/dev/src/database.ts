import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { Client } from 'pg';
import { StopError } from './commands.ts';
import { ROOT } from './settings.ts';

/** `foreign`: it holds tables, but not those of this platform. */
export type DatabaseContent = 'nothing' | 'tables' | 'shop' | 'foreign';

const FIRST_MIGRATION = '0001-platform';

export const withDatabase = async <T>(url: string, work: (client: Client) => Promise<T>): Promise<T> => {
  const client = new Client({ connectionString: url, connectionTimeoutMillis: 10_000 });
  await client.connect().catch((error: unknown) => {
    const { host, pathname } = new URL(url);
    throw new StopError(`Không vào được database ${host}${pathname}: ${String(error)}`);
  });
  try {
    return await work(client);
  } finally {
    await client.end();
  }
};

const hasRow = async (client: Client, sql: string, values: readonly unknown[] = []): Promise<boolean> =>
  (await client.query(sql, [...values])).rows.length > 0;

/** Reads only. A database counts as empty while nobody has an account and nothing is for sale. */
export const contentOf = (url: string): Promise<DatabaseContent> =>
  withDatabase(url, async (client) => {
    const hasTables = await hasRow(
      client,
      `SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE c.relkind IN ('r', 'p', 'v', 'm') AND n.nspname <> 'information_schema' AND n.nspname !~ '^pg_'
          -- Tables that an extension brings, such as PostGIS, belong to nobody.
          AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = c.oid AND d.deptype = 'e') LIMIT 1`,
    );
    if (!hasTables) return 'nothing';
    const isOurs =
      (await hasRow(client, `SELECT 1 WHERE to_regclass('public.schema_migration') IS NOT NULL`)) &&
      (await hasRow(client, 'SELECT 1 FROM public.schema_migration WHERE name = $1', [FIRST_MIGRATION]));
    if (!isOurs) return 'foreign';
    // The first start may have stopped before the tables of these two were there.
    const isComplete = await hasRow(
      client,
      `SELECT 1 WHERE to_regclass('identity."user"') IS NOT NULL AND to_regclass('products.product') IS NOT NULL`,
    );
    if (!isComplete) return 'tables';
    return (await hasRow(
      client,
      `SELECT 1 WHERE EXISTS (SELECT 1 FROM identity."user") OR EXISTS (SELECT 1 FROM products.product)`,
    ))
      ? 'shop'
      : 'tables';
  });

const contentOfMigration = (name: string): string => {
  const file = path.join(ROOT, 'apps/server/src/database/migrations', `${name}.ts`);
  return existsSync(file) ? readFileSync(file, 'utf8') : '';
};

/** What the migrations that ran in this database say today. */
const migrationsOf = async (client: Client): Promise<string> => {
  const { rows } = await client.query<{ name: string }>('SELECT name FROM public.schema_migration ORDER BY name');
  return createHash('sha256')
    .update(rows.map(({ name }) => contentOfMigration(name)).join('\n'))
    .digest('hex');
};

/**
 * Until the first real shop runs them, a change of a table goes into the migration that creates it, and a database that
 * is older than the change never gets it. `rememberTables` notes in a comment what the migrations said when they ran.
 */
export const hasTablesOfThisVersion = (url: string): Promise<boolean> =>
  withDatabase(url, async (client) => {
    const { rows } = await client.query<{ noted: string | null }>(
      `SELECT obj_description('public.schema_migration'::regclass) AS noted`,
    );
    const noted = rows[0]?.noted ?? null;
    return noted === null || noted === (await migrationsOf(client));
  });

export const rememberTables = (url: string): Promise<void> =>
  withDatabase(url, async (client) => {
    await client.query(`COMMENT ON TABLE public.schema_migration IS '${await migrationsOf(client)}'`);
  });
