import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { ICustomerContact, IShopRecords } from '../../application/ports/shop-records.interface.js';
import type { IMarketplacePolicy } from '../../domain/guarantee.policy.js';
import type { ListingCondition } from '../../domain/listing.entity.js';

/**
 * Reads, and never writes, the tables of identity, policies, categories, products and orders. Their modules are not
 * built yet; each query moves behind the facade of its module when that exists.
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

  hasCategory(id: number, transaction: ITransaction): Promise<boolean> {
    return this.exists('FROM categories.category WHERE id = :id', { id }, transaction);
  }

  isConditionOffered(condition: ListingCondition, transaction: ITransaction): Promise<boolean> {
    const query = 'FROM products.product_condition_type WHERE key = :condition AND is_active';
    return this.exists(query, { condition }, transaction);
  }

  async hasSales(listingIds: readonly number[], transaction: ITransaction): Promise<boolean> {
    if (listingIds.length === 0) return false;
    return this.exists('FROM orders.order_item WHERE product_id IN (:ids)', { ids: [...listingIds] }, transaction);
  }

  private async exists(query: string, replacements: Record<string, unknown>, transaction: ITransaction) {
    return (await this.select(`SELECT 1 ${query} LIMIT 1`, replacements, transaction)).length > 0;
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
