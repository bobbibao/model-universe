import { type Client, escapeIdentifier } from 'pg';
import { ADDED_COLUMNS, MAPPED_TABLES, newColumnName, newTableName, RESHAPED, schemaOf } from './mapping.js';

export type Side = 'source' | 'target';
/** Every value is read as PostgreSQL's own text: nothing passes through a JavaScript number or date. */
export type Row = Readonly<Record<string, string | null>>;

export interface ICatalogColumn {
  readonly schema: string;
  readonly table: string;
  readonly column: string;
  readonly type: string;
  /** `e` for an enum, as in `pg_type.typtype`. */
  readonly kind: string;
}

interface IColumn {
  /** The value as SQL over the old table. */
  readonly source: string;
  readonly newName: string;
  /** Type in the new database. */
  readonly type: string;
  readonly enumType: string | undefined;
}

export interface ITable {
  readonly oldName: string;
  readonly name: string;
  readonly schema: string;
  /** `<schema>.<table>` in the new database: how checks, messages and the report name it. */
  readonly newName: string;
  readonly columns: readonly IColumn[];
}

export const locationOf = (table: ITable, side: Side): string =>
  side === 'source' ? `public.${escapeIdentifier(table.oldName)}` : `${table.schema}.${escapeIdentifier(table.name)}`;

/**
 * A `with` clause that offers the tables of either database under their new names, without schema, and new column names, so every
 * check is written once and runs on both.
 */
export function withTables(tables: readonly ITable[], side: Side): string {
  const relations = tables.map((table) => {
    const columns = table.columns.map(({ source, newName, type }) =>
      side === 'source' ? `(${source})::${type} as ${escapeIdentifier(newName)}` : escapeIdentifier(newName),
    );
    return `${escapeIdentifier(table.name)} as (select ${columns.join(', ')} from ${locationOf(table, side)})`;
  });
  return `with ${relations.join(',\n')}`;
}

export async function readColumns(client: Client): Promise<ICatalogColumn[]> {
  const { rows } = await client.query<ICatalogColumn>(`
    select n.nspname as schema, c.relname as "table", a.attname as "column", format_type(a.atttypid, -1) as type,
      t.typtype as kind
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
    join pg_type t on t.oid = a.atttypid
    where c.relkind in ('r', 'p') and n.nspname !~ '^(pg_|information_schema)'
    order by n.nspname, c.relname, a.attnum`);
  return rows;
}

/** Pairs every mapped table and column of the two databases and lists whatever has no counterpart. */
export function matchTables(
  source: readonly ICatalogColumn[],
  target: readonly ICatalogColumn[],
): { tables: ITable[]; problems: string[] } {
  const problems: string[] = [];
  const tables = MAPPED_TABLES.map((oldName): ITable => {
    const [name, schema, reshaped] = [newTableName(oldName), schemaOf(oldName), RESHAPED[oldName]];
    const table = { oldName, name, schema, newName: `${schema}.${name}` };
    const oldColumns = source.filter((column) => column.schema === 'public' && column.table === oldName);
    const newColumns = target.filter((column) => column.schema === schema && column.table === name);
    if (!oldColumns.length) problems.push(`The source has no table ${oldName}.`);
    if (!newColumns.length) problems.push(`The target has no table ${table.newName}.`);
    if (!oldColumns.length || !newColumns.length) return { ...table, columns: [] };

    const typeOf = (newName: string) => newColumns.find(({ column }) => column === newName)?.type;
    const moved = oldColumns
      .filter(({ column }) => !reshaped?.replaced.includes(column))
      .map(({ column, type, kind }): IColumn => {
        const newName = newColumnName(oldName, column);
        const newType = typeOf(newName);
        if (!newType)
          problems.push(`Column ${oldName}.${column} is unknown: the target has no ${table.newName}.${newName}.`);
        else if (!holds(newType, kind === 'e' ? 'character varying' : type))
          problems.push(`Column ${oldName}.${column} is ${type}, but ${table.newName}.${newName} is ${newType}.`);
        return {
          source: escapeIdentifier(column),
          newName,
          type: newType ?? type,
          enumType: kind === 'e' ? type : undefined,
        };
      });
    const computed = Object.entries(reshaped?.computed ?? {}).map(([newName, sql]): IColumn => {
      const type = typeOf(newName);
      if (!type) problems.push(`The target has no column ${table.newName}.${newName}.`);
      return { source: sql, newName, type: type ?? 'text', enumType: undefined };
    });
    const columns = [...moved, ...computed];
    for (const { column } of newColumns)
      if (!columns.some(({ newName }) => newName === column) && !ADDED_COLUMNS[table.newName]?.includes(column))
        problems.push(`Column ${table.newName}.${column} has no counterpart in the source.`);
    return { ...table, columns };
  });
  return { tables, problems };
}

const holds = (newType: string, oldType: string) =>
  newType === oldType || (newType === 'text' && oldType === 'character varying');
