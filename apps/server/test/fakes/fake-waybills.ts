import { QueryTypes, type Transaction } from 'sequelize';
import type { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IWaybills, WaybillState } from '#modules/sales/orders/application/ports/waybills.interface.js';

/** The waybills in the database, and a carrier that cancels them, until `isDown`. */
export class FakeWaybills implements IWaybills {
  readonly cancelled: { readonly orderId: number; readonly reason: string }[] = [];
  isDown = false;

  constructor(private readonly database: Sequelize) {}

  async stateOf(orderId: number, transaction?: ITransaction): Promise<WaybillState> {
    const waybills = await this.database.query<{ status: string }>(
      `SELECT status FROM shipping.order_shipment
        WHERE order_id = :orderId AND status NOT IN ('CANCELLED', 'RETURNED')`,
      {
        replacements: { orderId },
        type: QueryTypes.SELECT,
        transaction: (transaction as Transaction | undefined) ?? null,
      },
    );
    if (waybills.length === 0) return 'none';
    return waybills.every(({ status }) => status === 'AWAITING_PICKUP') ? 'at_shop' : 'picked_up';
  }

  async cancelAll(orderId: number, reason: string): Promise<void> {
    if (this.isDown) throw new Error('The carrier does not answer.');
    this.cancelled.push({ orderId, reason });
    await this.database.query(`UPDATE shipping.order_shipment SET status = 'CANCELLED' WHERE order_id = :orderId`, {
      replacements: { orderId },
    });
  }
}
