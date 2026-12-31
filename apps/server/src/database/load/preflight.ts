import { type Client, escapeIdentifier } from 'pg';
import { type ITable, locationOf, matchTables, readColumns, withTables } from './catalog.js';
import { ADDED_COLUMNS, IGNORED_TABLES, MAPPED_TABLES, RESHAPED } from './mapping.js';

/** The last of the old shop's migrations this mapping was written for, and how many there are up to it. */
export const LAST_OLD_MIGRATION = '2026-12-13-70-checkout-breakdown';
export const OLD_MIGRATION_COUNT = 82;

interface ICheckConstraint {
  readonly table: string;
  readonly name: string;
  readonly expression: string;
  /** Set when the check is about one column only. */
  readonly column: string | null;
}

const refuse = (problems: readonly string[]) => {
  if (problems.length) throw new Error(`The load did not start:\n- ${problems.join('\n- ')}`);
};

/** Everything that would make the copy incomplete or fail halfway, reported as one list. Returns the paired tables. */
export async function preflight(source: Client, target: Client, pending: readonly string[]): Promise<ITable[]> {
  refuse(pending.map((name) => `The target has not run migration ${name}.`));
  const [oldColumns, newColumns] = await Promise.all([readColumns(source), readColumns(target)]);
  const oldTables = new Set(
    oldColumns.map(({ schema, table }) => (schema === 'public' ? table : `${schema}.${table}`)),
  );
  const { tables, problems } = matchTables(oldColumns, newColumns);
  refuse([
    ...[...oldTables]
      .filter((table) => !MAPPED_TABLES.includes(table) && !(table in IGNORED_TABLES))
      .map((table) => `The source has an unknown table ${table}.`),
    ...(oldTables.has('SequelizeMeta')
      ? await oldMigrationProblems(source)
      : ['The source has no SequelizeMeta: it is not a copy of the live shop.']),
    ...problems,
  ]);
  refuse([
    ...(await filledTables(target, tables)),
    ...(await lostValues(source)),
    ...(await refusedValues(source, target, tables)),
  ]);
  return tables;
}

async function oldMigrationProblems(source: Client): Promise<string[]> {
  const { rows } = await source.query<{ name: string }>('select name from "SequelizeMeta"');
  const last = rows
    .map(({ name }) => name)
    .sort()
    .at(-1);
  return last === LAST_OLD_MIGRATION && rows.length === OLD_MIGRATION_COUNT
    ? []
    : [
        `The source ran ${rows.length} migrations up to ${last ?? 'none'}; ` +
          `the mapping expects ${OLD_MIGRATION_COUNT} up to ${LAST_OLD_MIGRATION}.`,
      ];
}

async function filledTables(target: Client, tables: readonly ITable[]): Promise<string[]> {
  const { rows } = await target.query<{ problem: string }>(
    tables
      .map((table) => locationOf(table, 'target'))
      .map(
        (table) => `select 'The target already has rows in ${table}.' as problem where exists (select from ${table})`,
      )
      .join(' union all '),
  );
  return rows.map(({ problem }) => problem);
}

async function lostValues(source: Client): Promise<string[]> {
  const { rows } = await source.query<{ problem: string }>(
    Object.entries(RESHAPED)
      .map(
        ([table, { replaced, keepsEveryValue }]) => `
          select '${table}: ' || count(*) || ' rows would lose a value of ${replaced.join(' or ')}.' as problem
          from public.${escapeIdentifier(table)} where (${keepsEveryValue}) is not true having count(*) > 0`,
      )
      .join(' union all '),
  );
  return rows.map(({ problem }) => problem);
}

/** Runs the checks of the new tables on the old rows, and on every label of the old enums, used or not. */
async function refusedValues(source: Client, target: Client, tables: readonly ITable[]): Promise<string[]> {
  const { rows: constraints } = await target.query<ICheckConstraint>(`
    select n.nspname || '.' || c.relname as "table", k.conname as name,
      pg_get_expr(k.conbin, k.conrelid) as expression, a.attname as "column"
    from pg_constraint k
    join pg_class c on c.oid = k.conrelid
    join pg_namespace n on n.oid = c.relnamespace
    left join pg_attribute a on a.attrelid = c.oid and k.conkey = array[a.attnum]
    where k.contype = 'c'`);
  const problems: string[] = [];
  for (const table of tables) {
    // A check can name a column the old shop has nothing for, alone or beside others.
    const added = (ADDED_COLUMNS[table.newName] ?? []).map((column) => `null as ${escapeIdentifier(column)}`);
    const oldRows = `(select ${['*', ...added].join(', ')} from ${escapeIdentifier(table.name)}) as old_row`;
    for (const { name, expression, column } of constraints.filter((check) => check.table === table.newName)) {
      const { rows } = await source.query<{ count: string }>(
        `${withTables([table], 'source')} select count(*) from ${oldRows} where not (${expression})`,
      );
      if (rows[0]?.count !== '0') problems.push(`${table.name}: ${rows[0]?.count ?? ''} rows break the check ${name}.`);

      const enumType = table.columns.find(({ newName }) => newName === column)?.enumType;
      if (!column || !enumType) continue;
      const { rows: labels } = await source.query<{ label: string }>(
        `select label from unnest(enum_range(null::${enumType})::varchar[]) as label,
           lateral (select label as ${escapeIdentifier(column)}) as value where not (${expression})`,
      );
      problems.push(...labels.map(({ label }) => `${table.name}.${column}: the check ${name} refuses "${label}".`));
    }
  }
  return problems;
}
