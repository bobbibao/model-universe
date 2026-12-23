import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type {
  IApprovedPolicy,
  ICustomerContact,
  IShopRecords,
} from '../../application/ports/shop-records.interface.js';
import type { ISaleRecords } from '../../domain/pawn-disposal.policy.js';
import { optionally } from './request-queries.js';

type TransferRecord = NonNullable<ISaleRecords['receipt']>;

const TRANSFER = `id, amount_vnd AS "amountVnd", external_reference AS "externalReference", created_at AS "createdAt"`;

/**
 * Reads, and never writes, the tables of identity, policies, payments and returns. Their modules are not built yet or
 * do not answer this; each query moves behind the facade of its module when that does.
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

  async findPolicy(name: 'buyback' | 'pawn', transaction: ITransaction): Promise<IApprovedPolicy | null> {
    const [policy] = await this.select<IApprovedPolicy>(
      `SELECT version, settings FROM policies.commerce_policy WHERE name = :name ORDER BY version DESC, id DESC
        LIMIT 1`,
      { name },
      transaction,
    );
    return policy ?? null;
  }

  async findSaleRecords(orderId: number, transaction?: ITransaction): Promise<ISaleRecords> {
    const ofOrder = { orderId };
    const [openReturn] = await this.select(
      `SELECT 1 FROM returns.return_request
        WHERE order_id = :orderId AND status <> 'REJECTED' AND resolution_status IS DISTINCT FROM 'resolved' LIMIT 1`,
      ofOrder,
      transaction,
    );
    const [receipt] = await this.select<TransferRecord>(
      `SELECT ${TRANSFER} FROM payments.order_receipt WHERE order_id = :orderId`,
      ofOrder,
      transaction,
    );
    const [prepayment] = await this.select<TransferRecord>(
      `SELECT ${TRANSFER} FROM payments.order_prepayment WHERE order_id = :orderId AND kind = 'receipt'`,
      ofOrder,
      transaction,
    );
    const refunds = await this.select<ISaleRecords['refunds'][number]>(
      `SELECT id, merchandise_vnd AS "merchandiseVnd", line_refunds AS lines
         FROM payments.order_refund WHERE order_id = :orderId ORDER BY id`,
      ofOrder,
      transaction,
    );
    return {
      receipt: receipt ?? null,
      prepayment: prepayment ?? null,
      hasOpenReturn: openReturn !== undefined,
      refunds,
    };
  }

  private select<T extends object>(
    query: string,
    replacements: Record<string, unknown>,
    transaction?: ITransaction,
  ): Promise<T[]> {
    return this.sequelize.query<T>(query, { replacements, type: QueryTypes.SELECT, ...optionally(transaction) });
  }
}
