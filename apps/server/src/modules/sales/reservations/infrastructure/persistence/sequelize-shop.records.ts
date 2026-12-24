import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { ICustomer, IHoldPolicy, IShopRecords } from '../../application/ports/shop-records.interface.js';

/** Reads, and never writes, the tables of policies and identity, until their modules answer this. */
@Injectable()
export class SequelizeShopRecords implements IShopRecords {
  constructor(private readonly sequelize: Sequelize) {}

  async findPolicy(transaction: ITransaction): Promise<IHoldPolicy | null> {
    const [policy] = await this.sequelize.query<IHoldPolicy>(
      `SELECT version, settings ->> 'ruleVersion' AS "ruleVersion" FROM policies.commerce_policy
        WHERE name = 'reservation' ORDER BY version DESC, id DESC LIMIT 1`,
      { type: QueryTypes.SELECT, transaction: toSequelizeTransaction(transaction) },
    );
    return policy ?? null;
  }

  async listCustomers(userIds: readonly number[]): Promise<ReadonlyMap<number, ICustomer>> {
    if (userIds.length === 0) return new Map();
    const customers = await this.sequelize.query<ICustomer>(
      `SELECT id, coalesce(nullif(trim(concat(last_name, ' ', first_name)), ''), email) AS name, email,
              nullif(phone, '') AS phone
         FROM identity."user" WHERE id IN (:userIds)`,
      { replacements: { userIds: [...new Set(userIds)] }, type: QueryTypes.SELECT },
    );
    return new Map(customers.map((customer) => [customer.id, customer]));
  }
}
