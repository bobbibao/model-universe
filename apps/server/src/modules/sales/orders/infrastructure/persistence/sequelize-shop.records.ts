import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IShopRecords } from '../../application/ports/shop-records.interface.js';

/**
 * Reads, and never writes, the tables of identity and shipping. Each query moves behind the facade of its module when
 * that exists.
 */
@Injectable()
export class SequelizeShopRecords implements IShopRecords {
  constructor(private readonly sequelize: Sequelize) {}

  async findEmail(userId: number, transaction?: ITransaction): Promise<string | null> {
    const user = await this.first<{ email: string }>(
      'SELECT email FROM identity."user" WHERE id = :userId',
      { userId },
      transaction,
    );
    return user?.email ?? null;
  }

  async hasWaybill(orderId: number, transaction?: ITransaction): Promise<boolean> {
    const shipment = await this.first(
      `SELECT id FROM shipping.order_shipment
        WHERE order_id = :orderId AND status NOT IN ('CANCELLED', 'RETURNED') LIMIT 1`,
      { orderId },
      transaction,
    );
    return shipment !== undefined;
  }

  private async first<T extends object>(
    query: string,
    replacements: Record<string, unknown>,
    transaction?: ITransaction,
  ): Promise<T | undefined> {
    const [row] = await this.sequelize.query<T>(query, {
      replacements,
      type: QueryTypes.SELECT,
      transaction: transaction ? toSequelizeTransaction(transaction) : null,
    });
    return row;
  }
}
