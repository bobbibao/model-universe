import { type Client, escapeIdentifier } from 'pg';
import { type ITable, locationOf, type Row, type Side, withTables } from './catalog.js';
import { newColumnName } from './mapping.js';

const BATCH_ROWS = 1000;

export interface IReference {
  readonly child: string;
  readonly parent: string;
}

/** Parents before children. A table that references itself is no obstacle: see `copyTables`. */
export function copyOrder(tables: readonly string[], references: readonly IReference[]): string[] {
  const waiting = new Set(tables);
  const order: string[] = [];
  while (waiting.size) {
    const ready = [...waiting].filter(
      (table) => !references.some(({ child, parent }) => child === table && parent !== table && waiting.has(parent)),
    );
    if (!ready.length) throw new Error(`These tables reference each other in a circle: ${[...waiting].join(', ')}.`);
    for (const table of ready) waiting.delete(table);
    order.push(...ready);
  }
  return order;
}

export async function copyTables(source: Client, target: Client, tables: readonly ITable[]): Promise<void> {
  const { rows: references } = await target.query<IReference>(`
    select cn.nspname || '.' || c.relname as child, pn.nspname || '.' || p.relname as parent
    from pg_constraint k
    join pg_class c on c.oid = k.conrelid join pg_namespace cn on cn.oid = c.relnamespace
    join pg_class p on p.oid = k.confrelid join pg_namespace pn on pn.oid = p.relnamespace
    where k.contype = 'f'`);
  const byName = new Map(tables.map((table) => [table.newName, table]));
  for (const name of copyOrder([...byName.keys()], references)) {
    const table = byName.get(name);
    // Foreign keys are checked at the end of a statement, so rows that reference their own table go in one statement.
    const isSelfReferencing = references.some(({ child, parent }) => child === name && parent === name);
    if (table) await copyTable(source, target, table, isSelfReferencing ? 'all' : BATCH_ROWS);
  }
}

async function copyTable(source: Client, target: Client, table: ITable, batch: number | 'all'): Promise<void> {
  const { columns } = table;
  const names = columns.map(({ newName }) => escapeIdentifier(newName)).join(', ');
  const insert = `
    insert into ${locationOf(table, 'target')} (${names})
    select ${columns.map(({ type }, index) => `v${index}::${type}`).join(', ')}
    from unnest(${columns.map((_, index) => `$${index + 1}::text[]`).join(', ')})
      as batch(${columns.map((_, index) => `v${index}`).join(', ')})`;
  await source.query(
    `declare batch no scroll cursor for ${withTables([table], 'source')} select * from ${escapeIdentifier(table.name)}`,
  );
  const next = () => source.query<(string | null)[]>({ text: `fetch ${batch} from batch`, rowMode: 'array' });
  for (let { rows } = await next(); rows.length; { rows } = await next())
    await target.query(
      insert,
      columns.map((_, index) => rows.map((row) => row[index])),
    );
  await source.query('close batch');
}

/** Where every serial (old) or identity (new) sequence stands, named after its column in the new database. */
export async function readSequences(client: Client, tables: readonly ITable[], side: Side): Promise<Row[]> {
  const { rows: sequences } = await client.query<{ sequence: string; schema: string; table: string; column: string }>(`
    select s.oid::regclass::text as sequence, n.nspname as schema, c.relname as "table", a.attname as "column"
    from pg_class s
    join pg_depend d on d.classid = 'pg_class'::regclass and d.objid = s.oid and d.deptype in ('a', 'i')
      and d.refclassid = 'pg_class'::regclass
    join pg_class c on c.oid = d.refobjid
    join pg_namespace n on n.oid = c.relnamespace
    join pg_attribute a on a.attrelid = c.oid and a.attnum = d.refobjsubid
    where s.relkind = 'S'`);
  const positions = sequences.flatMap(({ sequence, schema, table: name, column }) => {
    const table = tables.find(
      (mapped) =>
        name === (side === 'source' ? mapped.oldName : mapped.name) &&
        schema === (side === 'source' ? 'public' : mapped.schema),
    );
    if (!table) return [];
    const newName = `${table.newName}.${side === 'source' ? newColumnName(name, column) : column}`;
    return `select '${newName}' as name, last_value, is_called from ${sequence}`;
  });
  const { rows } = await client.query<Row>(positions.join(' union all '));
  return rows;
}

/** An id that was used once must never come back, so the position is carried over and not set to `max(id)`. */
export async function copySequences(positions: readonly Row[], target: Client): Promise<void> {
  for (const { name, last_value, is_called } of positions) {
    const { rows } = await target.query<{ sequence: string | null }>(
      `select pg_get_serial_sequence(format('%I.%I', $1::text, $2::text), $3) as sequence`,
      name?.split('.'),
    );
    const sequence = rows[0]?.sequence;
    if (!sequence) continue; // The comparison afterwards reports it.
    // `setval` alone survives a rollback; `restart` first gives the sequence storage that belongs to this transaction.
    await target.query(`alter sequence ${sequence} restart`);
    await target.query('select setval($1, $2, $3)', [sequence, last_value, is_called]);
  }
}
