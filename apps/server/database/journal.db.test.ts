import { QueryTypes, Sequelize, type Transaction } from 'sequelize';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { up } from './migrations/0041-journal.js';
import { createMigrator } from './migrator.js';

type Line = readonly [accountCode: string, side: 'debit' | 'credit', amountVnd: number];

// Its own database: append-only rows cannot be cleaned up for the other tests.
let sequelize: Sequelize;
beforeAll(async () => {
  const url = new URL(inject('databaseUrl'));
  const server = new Sequelize(url.href, { logging: false });
  await server.query('create database journal_test');
  await server.close();
  url.pathname = '/journal_test';
  sequelize = new Sequelize(url.href, { logging: false });
  await createMigrator(sequelize).up();
});
afterAll(() => sequelize.close());

const addLines = async (entryId: string, lines: readonly Line[], transaction: Transaction) => {
  for (const line of lines)
    await sequelize.query(
      'insert into finance.journal_line (entry_id, account_code, side, amount_vnd) values (?, ?, ?, ?)',
      { replacements: [entryId, ...line], transaction },
    );
};

const post = (idempotencyKey: string, lines: readonly Line[], reversesEntryId: string | null = null) =>
  sequelize.transaction(async (transaction) => {
    const [entry] = await sequelize.query<{ id: string }>(
      `insert into finance.journal_entry
         (idempotency_key, source_module, source_type, source_id, occurred_at, description, reverses_entry_id)
       values (?, 'payments', 'order_prepayment', '42', '2026-01-01T00:00:00Z', 'Deposit', ?) returning id`,
      { replacements: [idempotencyKey, reversesEntryId], type: QueryTypes.SELECT, transaction },
    );
    await addLines(entry!.id, lines, transaction);
    return entry!.id;
  });

const DEPOSIT: readonly Line[] = [
  ['payos_bank', 'debit', 50_000],
  ['customer_deposits', 'credit', 50_000],
];
const REVERSED_DEPOSIT: readonly Line[] = [
  ['customer_deposits', 'debit', 50_000],
  ['payos_bank', 'credit', 50_000],
];
const NOT_BALANCED = 'needs two or more lines with equal debit and credit';

const count = async (table: string) => {
  const [row] = await sequelize.query<{ count: number }>(`select count(*)::int as count from finance.${table}`, {
    type: QueryTypes.SELECT,
  });
  return row?.count;
};

it('seeds the chart of accounts and posts nothing', async () => {
  expect(await count('ledger_account')).toBe(13);
  expect(await count('journal_entry')).toBe(0);
});

it('accepts a balanced entry of several lines', async () => {
  await expect(
    post('balanced', [
      ['customer_deposits', 'debit', 90_000],
      ['discounts_and_vouchers', 'debit', 10_000],
      ['sales_revenue', 'credit', 100_000],
    ]),
  ).resolves.toBeDefined();
});

it.each<[string, readonly Line[]]>([
  ['without lines', []],
  ['with one line', DEPOSIT.slice(0, 1)],
  [
    'whose debit and credit differ',
    [
      ['payos_bank', 'debit', 50_000],
      ['customer_deposits', 'credit', 49_999],
    ],
  ],
])('rejects an entry %s at commit', async (name, lines) => {
  const before = await count('journal_entry');
  await expect(post(name, lines)).rejects.toThrow(NOT_BALANCED);
  expect(await count('journal_entry')).toBe(before);
});

it('rejects lines added to an old entry, balanced or not', async () => {
  const entryId = await post('late-lines', DEPOSIT);
  for (const lines of [DEPOSIT, DEPOSIT.slice(0, 1)])
    await expect(sequelize.transaction((transaction) => addLines(entryId, lines, transaction))).rejects.toThrow(
      NOT_BALANCED,
    );
});

it.each([0, -1])('rejects an amount of %d', async (amountVnd) => {
  await expect(
    post(`amount ${amountVnd}`, [
      ['payos_bank', 'debit', amountVnd],
      ['customer_deposits', 'credit', amountVnd],
    ]),
  ).rejects.toThrow('journal_line_amount_positive');
});

it('posts a business event once', async () => {
  await post('once', DEPOSIT);
  await expect(post('once', DEPOSIT)).rejects.toMatchObject({ name: 'SequelizeUniqueConstraintError' });
});

it('reverses an existing entry once', async () => {
  const entryId = await post('mistake', DEPOSIT);
  await post('reversal', REVERSED_DEPOSIT, entryId);
  await expect(post('second reversal', REVERSED_DEPOSIT, entryId)).rejects.toMatchObject({
    name: 'SequelizeUniqueConstraintError',
  });
  await expect(post('reversal of nothing', REVERSED_DEPOSIT, '999999')).rejects.toMatchObject({
    name: 'SequelizeForeignKeyConstraintError',
  });
});

it('rejects changes, deletions and truncation', async () => {
  await post('append-only', DEPOSIT);
  for (const statement of [
    `update finance.journal_entry set description = 'x'`,
    'delete from finance.journal_entry',
    'truncate finance.journal_entry cascade',
    'update finance.journal_line set amount_vnd = 1',
    'delete from finance.journal_line',
    'truncate finance.journal_line',
  ])
    await expect(sequelize.query(statement), statement).rejects.toThrow('The journal is append-only');
});

it('can run again and keeps accounts, entries and rules', async () => {
  await post('before second run', DEPOSIT);
  const before = await count('journal_entry');
  await sequelize.transaction((transaction) => up({ sequelize, transaction }));
  expect(await count('ledger_account')).toBe(13);
  expect(await count('journal_entry')).toBe(before);
  await expect(post('after second run', [])).rejects.toThrow(NOT_BALANCED);
});
