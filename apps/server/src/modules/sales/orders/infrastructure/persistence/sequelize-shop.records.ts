import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { ICustomerName, IShopRecords } from '../../application/ports/shop-records.interface.js';

/** Reads, and never writes, the table of identity until its facade answers this. */
@Injectable()
export class SequelizeShopRecords implements IShopRecords {
  constructor(private readonly sequelize: Sequelize) {}

  async findEmail(userId: number, transaction?: ITransaction): Promise<string | null> {
    const [user] = await this.sequelize.query<{ email: string }>(
      'SELECT email FROM identity."user" WHERE id = :userId',
      {
        replacements: { userId },
        type: QueryTypes.SELECT,
        transaction: transaction ? toSequelizeTransaction(transaction) : null,
      },
    );
    return user?.email ?? null;
  }

  async listCustomers(userIds: readonly number[]): Promise<ICustomerName[]> {
    if (!userIds.length) return [];
    return this.sequelize.query<ICustomerName>(
      `SELECT id, email, first_name AS "firstName", last_name AS "lastName"
         FROM identity."user" WHERE id IN (:userIds)`,
      { replacements: { userIds: [...userIds] }, type: QueryTypes.SELECT },
    );
  }
}
