import { Injectable } from '@nestjs/common';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';

@Injectable()
export class CapitalLock {
  constructor(private readonly sequelize: Sequelize) {}

  /** Until the transaction ends nobody else writes into these books: each entry depends on all others. */
  async take(transaction: ITransaction): Promise<void> {
    await this.sequelize.query(`SELECT pg_advisory_xact_lock(hashtext('capital_writes'))`, {
      transaction: toSequelizeTransaction(transaction),
    });
  }
}
