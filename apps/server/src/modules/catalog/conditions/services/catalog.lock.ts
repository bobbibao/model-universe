import { Injectable } from '@nestjs/common';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';

@Injectable()
export class CatalogLock {
  constructor(private readonly sequelize: Sequelize) {}

  /** Until the transaction ends nobody else changes conditions or what products are. Orders and stock go on. */
  async take(transaction: ITransaction): Promise<void> {
    await this.sequelize.query('SELECT pg_advisory_xact_lock(20261027, 54)', {
      transaction: toSequelizeTransaction(transaction),
    });
  }
}
