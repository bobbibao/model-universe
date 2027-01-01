import { QueryTypes, type Sequelize } from 'sequelize';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from './sequelize-transaction.js';

/** The id of a row that is added later in this transaction, for business objects that need theirs from the start. */
export const nextId = async (
  sequelize: Sequelize,
  table: `${string}.${string}`,
  transaction: ITransaction,
): Promise<number> => {
  const [row] = await sequelize.query<{ id: number }>(
    `SELECT nextval(pg_get_serial_sequence(:table, 'id'))::integer AS id`,
    { replacements: { table }, type: QueryTypes.SELECT, transaction: toSequelizeTransaction(transaction) },
  );
  if (!row) throw new Error(`The sequence of ${table} gave no id.`);
  return row.id;
};
