import type { Transaction } from 'sequelize';
import type { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';

/** The queues of the shop show the newest hundred, as today. */
export const PAGE_SIZE = 100;

export const NEWEST_FIRST: [string, string][] = [
  ['createdAt', 'DESC'],
  ['id', 'DESC'],
];

export const optionally = (transaction: ITransaction | undefined): { transaction: Transaction | null } => ({
  transaction: transaction ? toSequelizeTransaction(transaction) : null,
});

/** Requests with the same key wait for each other, also before the first row exists. */
export const lockRequestKey = async (
  sequelize: Sequelize,
  namespace: number,
  { userId, requestKey }: { readonly userId: number; readonly requestKey: string },
  transaction: ITransaction,
): Promise<void> => {
  await sequelize.query('SELECT pg_advisory_xact_lock(:namespace, hashtext(:key))', {
    replacements: { namespace, key: `${userId}:${requestKey}` },
    transaction: toSequelizeTransaction(transaction),
  });
};
