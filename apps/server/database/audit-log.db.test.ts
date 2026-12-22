import { QueryTypes, Sequelize, Transaction } from 'sequelize';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { up } from './migrations/0040-audit-log.js';
import { createMigrator } from './migrator.js';

// Its own database: append-only rows cannot be cleaned up for the other tests.
let sequelize: Sequelize;
beforeAll(async () => {
  const url = new URL(inject('databaseUrl'));
  const server = new Sequelize(url.href, { logging: false });
  await server.query('create database audit_log_test');
  await server.close();
  url.pathname = '/audit_log_test';
  sequelize = new Sequelize(url.href, { logging: false, pool: { max: 10 } });
  await createMigrator(sequelize).up();
});
afterAll(() => sequelize.close());

const select = <T extends object>(sql: string, transaction?: Transaction) =>
  sequelize.query<T>(sql, { type: QueryTypes.SELECT, ...(transaction && { transaction }) });

const record = async (action: string, occurredAt = 'now()', transaction?: Transaction) => {
  await sequelize.query(
    `insert into audit.audit_event (occurred_at, actor_type, action, entity_type, entity_id, outcome, diff)
     values (${occurredAt}, 'job', '${action}', 'order', '42', 'success', '{"status": ["NEW", null]}')`,
    { ...(transaction && { transaction }) },
  );
};

const reportIncident = (referenceCode: string) =>
  sequelize.query(
    `insert into audit.incident_group (fingerprint) values ('checkout-timeout')
     on conflict (fingerprint) do update set incident_count = incident_group.incident_count + 1, last_seen_at = now();
     insert into audit.incident (reference_code, fingerprint, details)
     values ('${referenceCode}', 'checkout-timeout', '{"message": "timeout"}')`,
  );

const partitionOf = async (action: string) => {
  const [row] = await select<{ partition: string }>(
    `select tableoid::regclass::text as partition from audit.audit_event where action = '${action}'`,
  );
  return row?.partition;
};

const brokenRows = (table: string) => select<{ id: string }>(`select id from audit.verify_chain('${table}')`);

it('rejects changes, deletions and truncation, also on a partition', async () => {
  await record('append-only');
  await reportIncident('MU-APPEND');
  for (const table of ['audit.audit_event', 'audit.incident', await partitionOf('append-only')]) {
    for (const statement of [`update ${table} set request_id = 'x'`, `delete from ${table}`, `truncate ${table}`])
      await expect(sequelize.query(statement), statement).rejects.toThrow('The audit log is append-only.');
  }
});

it('keeps one unbroken chain with concurrent writers and rows of one statement', async () => {
  await Promise.all(
    Array.from({ length: 40 }, (_, index) =>
      sequelize.transaction(async (transaction) => {
        await record(`concurrent-${index}`, 'now()', transaction);
        await record(`concurrent-${index}`, 'now()', transaction);
      }),
    ),
  );
  await sequelize.query(
    `insert into audit.audit_event (actor_type, action, outcome) select 'job', 'batch', 'success' from generate_series(1, 5)`,
  );
  const [chain] = await select(
    `select count(*) = max(id) as gapless, count(distinct previous_hash) = count(*) - 1 as unforked from audit.audit_event`,
  );
  expect(chain).toEqual({ gapless: true, unforked: true });
  expect(await brokenRows('audit.audit_event')).toEqual([]);
});

it('ignores a position and hashes supplied by the writer', async () => {
  await sequelize.query(
    `insert into audit.audit_event (id, actor_type, action, outcome, previous_hash, hash)
     values (999999, 'job', 'forged', 'success', 'forged', 'forged')`,
  );
  const [row] = await select(
    `select id < 999999 and hash <> 'forged' as assigned from audit.audit_event where action = 'forged'`,
  );
  expect(row).toEqual({ assigned: true });
  expect(await brokenRows('audit.audit_event')).toEqual([]);
});

it('refuses a transaction whose snapshot could miss the previous row', async () => {
  await expect(
    sequelize.transaction({ isolationLevel: Transaction.ISOLATION_LEVELS.REPEATABLE_READ }, (transaction) =>
      record('repeatable-read', 'now()', transaction),
    ),
  ).rejects.toThrow('read committed');
});

it('verifies the same hashes in another time zone', async () => {
  await record('time-zone');
  await sequelize.transaction(async (transaction) => {
    await sequelize.query(`set local timezone = 'Asia/Ho_Chi_Minh'`, { transaction });
    expect(await select(`select * from audit.verify_chain('audit.audit_event')`, transaction)).toEqual([]);
  });
});

it.each([
  ['a changed value', `update tampered set reason = 'x' where id = 3`, '3'],
  [
    'a changed value with a new hash',
    `update tampered set reason = 'x' where id = 3;
    update tampered set hash = audit.row_hash(tampered) where id = 3`,
    '4',
  ],
  ['a deleted row', 'delete from tampered where id = 3', '4'],
  ['a deleted first row', 'delete from tampered where id = 1', '2'],
])('finds %s', async (_, tampering, brokenId) => {
  for (let index = 0; index < 5; index += 1) await record(`tampering-${index}`);
  // The chain is verified by column name, so a throwaway copy can be tampered with and the real triggers stay on.
  await sequelize.query('drop table if exists tampered; create table tampered as table audit.audit_event');
  expect(await brokenRows('tampered')).toEqual([]);
  await sequelize.query(tampering);
  expect(await brokenRows('tampered')).toEqual([{ id: brokenId }]);
});

it('continues the chain across months, whose limits are in UTC', async () => {
  await sequelize.query(`select audit.ensure_partitions('2031-03-15'), audit.ensure_partitions('2031-04-01')`);
  await record('april', `'2031-04-01T00:00:00Z'`);
  await record('march', `'2031-03-31T23:59:59.999Z'`);
  expect(await partitionOf('march')).toBe('audit.audit_event_2031_03');
  expect(await partitionOf('april')).toBe('audit.audit_event_2031_04');
  expect(await brokenRows('audit.audit_event')).toEqual([]);
});

it('has partitions for the current and the next month', async () => {
  await record('this-month');
  await record('next-month', `date_trunc('month', now(), 'UTC') + interval '1 month'`);
  expect(await partitionOf('this-month')).toMatch(/_\d{4}_\d{2}$/);
  expect(await partitionOf('next-month')).toMatch(/_\d{4}_\d{2}$/);
});

it('keeps a month in the default partition when its rows came before its partition', async () => {
  await record('late-job', `'2032-05-10T00:00:00Z'`);
  await sequelize.query(`select audit.ensure_partitions('2032-05-01')`);
  await sequelize.query(`select audit.ensure_partitions('2032-06-01')`);
  await record('after-late-job', `'2032-05-11T00:00:00Z'`);
  await record('month-after', `'2032-06-01T00:00:00Z'`);
  expect(await partitionOf('late-job')).toBe('audit.audit_event_default');
  expect(await partitionOf('after-late-job')).toBe('audit.audit_event_default');
  expect(await partitionOf('month-after')).toBe('audit.audit_event_2032_06');
  expect(await brokenRows('audit.audit_event')).toEqual([]);
});

it('groups incidents and never uses a reference code twice, also in another month', async () => {
  await reportIncident('MU-7K2Q');
  await expect(
    sequelize.query(
      `insert into audit.incident (occurred_at, reference_code, fingerprint, details)
       values ('2033-01-01T00:00:00Z', 'MU-7K2Q', 'checkout-timeout', '{}')`,
    ),
  ).rejects.toThrow('Incident reference code MU-7K2Q already exists.');
  expect(await brokenRows('audit.incident')).toEqual([]);
});

it('can run again and keeps the rows and the chain', async () => {
  await record('before-second-run');
  await sequelize.transaction((transaction) => up({ sequelize, transaction }));
  await record('after-second-run');
  expect(await partitionOf('before-second-run')).toBe(await partitionOf('after-second-run'));
  expect(await brokenRows('audit.audit_event')).toEqual([]);
  await expect(sequelize.query('delete from audit.audit_event')).rejects.toThrow('append-only');
});
