import type { Sequelize } from 'sequelize-typescript';
import { SequelizeWaybills } from '#modules/sales/orders/infrastructure/persistence/sequelize-waybills.js';

/** A carrier that cancels waybills, until `isDown`. */
export class FakeWaybills extends SequelizeWaybills {
  readonly cancelled: { readonly orderId: number; readonly reason: string }[] = [];
  isDown = false;

  constructor(private readonly database: Sequelize) {
    super(database);
  }

  override async cancelAll(orderId = 0, reason = ''): Promise<void> {
    if (this.isDown) throw new Error('The carrier does not answer.');
    this.cancelled.push({ orderId, reason });
    await this.database.query(`UPDATE shipping.order_shipment SET status = 'CANCELLED' WHERE order_id = :orderId`, {
      replacements: { orderId },
    });
  }
}
