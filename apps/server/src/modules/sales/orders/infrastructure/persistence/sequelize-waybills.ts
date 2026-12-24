import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { UnavailableError } from '#common/domain/errors.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IWaybills, WaybillState } from '../../application/ports/waybills.interface.js';

const AT_SHOP = ['CREATED', 'AWAITING_PICKUP'];

/** Reads the waybills until the shipping module exists; only that can talk to a carrier. */
@Injectable()
export class SequelizeWaybills implements IWaybills {
  constructor(private readonly sequelize: Sequelize) {}

  async stateOf(orderId: number, transaction?: ITransaction): Promise<WaybillState> {
    const waybills = await this.sequelize.query<{ status: string }>(
      `SELECT status FROM shipping.order_shipment
        WHERE order_id = :orderId AND status NOT IN ('CANCELLED', 'RETURNED')`,
      {
        replacements: { orderId },
        type: QueryTypes.SELECT,
        transaction: transaction ? toSequelizeTransaction(transaction) : null,
      },
    );
    if (waybills.length === 0) return 'none';
    return waybills.every(({ status }) => AT_SHOP.includes(status)) ? 'at_shop' : 'picked_up';
  }

  cancelAll(): Promise<void> {
    return Promise.reject(new UnavailableError('Waybills cannot be cancelled here yet.', { reason: 'NO_CARRIER' }));
  }
}
