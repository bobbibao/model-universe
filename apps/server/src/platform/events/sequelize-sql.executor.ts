import type { SqlExecutor, SqlTransaction } from '@nestjs/outbox/postgres';
import { type Sequelize, Transaction } from 'sequelize';

type IsolationLevel = keyof typeof Transaction.ISOLATION_LEVELS;

interface IPgClient {
  query(text: string, values: unknown[]): Promise<{ readonly rows: unknown[]; readonly rowCount: number | null }>;
}

const notATransaction = () =>
  Object.assign(new TypeError('Pass the open transaction of the unit of work.'), { code: 'ERR_SQL_NOT_A_TRANSACTION' });

/** Sequelize 6 keeps the node-postgres client of an open transaction on it, without typing it. */
const isOpen = (transaction: unknown): transaction is Transaction & { readonly connection: IPgClient } =>
  transaction instanceof Transaction &&
  'connection' in transaction &&
  transaction.connection !== undefined &&
  !('finished' in transaction && transaction.finished !== undefined);

/**
 * Runs the outbox store's SQL on Sequelize. The library ships executors for other clients, not for this one, and
 * `sqlExecutorContract()` in its testing kit checks this one.
 */
export class SequelizeSqlExecutor implements SqlExecutor {
  readonly dialect = 'postgres';

  constructor(private readonly sequelize: Sequelize) {}

  query<R extends object = Record<string, unknown>>(text: string, params?: readonly unknown[]): Promise<R[]> {
    return this.transaction((transaction) => transaction.query<R>(text, params));
  }

  async transaction<T>(
    work: (transaction: SqlTransaction) => Promise<T>,
    { isolationLevel }: { isolationLevel?: string } = {},
  ): Promise<T> {
    return this.sequelize.transaction(isolationLevel ? { isolationLevel: levelOf(isolationLevel) } : {}, async (tx) => {
      let failure: unknown;
      const transaction = this.on(tx, (error) => (failure = error));
      const result = await work(transaction);
      // PostgreSQL answers the COMMIT of a transaction with a failed statement with a silent ROLLBACK.
      if (failure !== undefined) {
        const cause = failure;
        await transaction.query('SELECT 1').catch(() => {
          throw new Error('Rolled back: the work caught the error of a failed statement.', { cause });
        });
      }
      return result;
    });
  }

  wrapTransaction(transaction: unknown): SqlTransaction {
    return this.on(transaction);
  }

  private on(transaction: unknown, onSettled: (error?: unknown) => void = () => undefined): SqlTransaction {
    if (!isOpen(transaction)) throw notATransaction();
    const run = async (text: string, params: readonly unknown[] = []) => {
      try {
        const result = await transaction.connection.query(text, [...params]);
        onSettled();
        return result;
      } catch (error) {
        onSettled(error);
        throw error;
      }
    };
    return {
      query: async <R extends object>(text: string, params?: readonly unknown[]) =>
        (await run(text, params)).rows as R[],
      execute: async (text, params) => ({
        affectedRows: (await run(text, params)).rowCount ?? 0,
      }),
    };
  }
}

const levelOf = (isolationLevel: string): Transaction.ISOLATION_LEVELS => {
  const name = isolationLevel.toUpperCase().replaceAll(' ', '_');
  if (!(name in Transaction.ISOLATION_LEVELS)) throw new TypeError(`Unknown isolation level: ${isolationLevel}`);
  return Transaction.ISOLATION_LEVELS[name as IsolationLevel];
};
