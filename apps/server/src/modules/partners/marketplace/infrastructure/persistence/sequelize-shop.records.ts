import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { ICustomerContact, IShopRecords } from '../../application/ports/shop-records.interface.js';
import type { IMarketplacePolicy } from '../../domain/guarantee.policy.js';

/**
 * Reads, and never writes, the tables of identity and policies: each query moves behind the facade of its module.
 */
@Injectable()
export class SequelizeShopRecords implements IShopRecords {
  constructor(private readonly sequelize: Sequelize) {}

  async findCustomer(userId: number): Promise<ICustomerContact | null> {
    const [customer] = await this.select<ICustomerContact>(
      `SELECT id, coalesce(nullif(trim(last_name || ' ' || first_name), ''), email) AS name, email,
              nullif(phone, '') AS phone
         FROM identity."user" WHERE id = :userId`,
      { userId },
    );
    return customer ?? null;
  }

  async findPolicy(transaction?: ITransaction): Promise<IMarketplacePolicy | null> {
    const [policy] = await this.select<IMarketplacePolicy>(
      `SELECT id, version, settings FROM policies.commerce_policy
        WHERE name = 'marketplace' ORDER BY version DESC LIMIT 1`,
      {},
      transaction,
    );
    return policy ?? null;
  }

  private select<T extends object>(
    query: string,
    replacements: Record<string, unknown>,
    transaction?: ITransaction,
  ): Promise<T[]> {
    return this.sequelize.query<T>(query, {
      replacements,
      type: QueryTypes.SELECT,
      transaction: transaction ? toSequelizeTransaction(transaction) : null,
    });
  }
}
