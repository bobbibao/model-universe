import { IdempotencyStorage } from '@nestjs/idempotency';
import { idempotencyStoreContract } from '@nestjs/idempotency/testing';
import { OutboxStorage } from '@nestjs/outbox';
import { PostgresOutboxStore } from '@nestjs/outbox/postgres';
import { outboxInboxStoreContract, outboxStoreContract } from '@nestjs/outbox/testing';
import { sqlExecutorContract } from '@nestjs/store-kit/testing';
import { Sequelize } from 'sequelize-typescript';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SequelizeSqlExecutor } from '#platform/events/sequelize-sql.executor.js';
import { PostgresIdempotencyStore } from '#platform/idempotency/postgres-idempotency.store.js';
import { createDatabase } from '../support/test-environment.js';

let sequelize: Sequelize;
beforeAll(async () => {
  sequelize = new Sequelize(await createDatabase(), { logging: false, pool: { max: 20 } });
});
afterAll(() => sequelize.close());

const transaction = <T>(work: (tx: unknown) => Promise<T>) => sequelize.transaction((tx) => work(tx));

describe('SQL executor', () => {
  for (const contract of sqlExecutorContract(() => ({
    executor: new SequelizeSqlExecutor(sequelize),
    transaction,
    root: sequelize,
  }))) {
    it(contract.name, () => contract.run());
  }
});

const createOutbox = async () => {
  await sequelize.query('TRUNCATE outbox.messages, outbox.dead_letters, outbox.inbox');
  const store = new PostgresOutboxStore(
    { executor: new SequelizeSqlExecutor(sequelize), schema: 'outbox', migrate: false },
    new OutboxStorage(),
  );
  await store.onModuleInit();
  return { store, transaction, notATransaction: sequelize };
};

describe('outbox store', () => {
  for (const contract of outboxStoreContract(createOutbox, { concurrent: true }))
    it(contract.name, () => contract.run());
});

describe('inbox store', () => {
  for (const contract of outboxInboxStoreContract(createOutbox, { concurrent: true }))
    it(contract.name, () => contract.run());
});

describe('idempotency store', () => {
  const createStore = () => new PostgresIdempotencyStore(sequelize, new IdempotencyStorage());
  /** Moves every key into the past instead of waiting, so a busy machine cannot miss the moment. */
  const advanceTime = (ms: number) =>
    sequelize.query("UPDATE platform.idempotency_key SET expires_at = expires_at - :ms * interval '1 ms'", {
      replacements: { ms },
    });
  for (const contract of idempotencyStoreContract(createStore, { concurrent: true, advanceTime, lockTtl: 60_000 }))
    it(contract.name, () => contract.run());

  it('prunes only expired keys', async () => {
    await sequelize.query('TRUNCATE platform.idempotency_key');
    const store = createStore();
    await store.acquire('key-1', 'running', 'f', 60_000);
    await store.acquire('key-2', 'expired', 'f', 60_000);
    await sequelize.query("UPDATE platform.idempotency_key SET expires_at = now() WHERE owner = 'expired'");
    await store.prune();
    const [rows] = await sequelize.query('SELECT owner FROM platform.idempotency_key');
    expect(rows).toEqual([{ owner: 'running' }]);
  });
});
