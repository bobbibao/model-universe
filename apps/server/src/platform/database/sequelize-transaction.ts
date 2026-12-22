import { Transaction } from 'sequelize';
import type { ITransaction } from '../../common/application/unit-of-work.interface.js';

/** The Sequelize transaction behind the one a use case passed along. */
export const toSequelizeTransaction = (transaction: ITransaction): Transaction => {
  if (!(transaction instanceof Transaction)) throw new TypeError('Not a transaction of this unit of work.');
  return transaction;
};
