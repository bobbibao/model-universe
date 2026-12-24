import { Injectable } from '@nestjs/common';
import { col, fn, where } from 'sequelize';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  INewSaleRefund,
  ISaleRefund,
  ISaleRefundRepository,
} from '../../application/ports/sale-refund.repository.interface.js';
import { OrderRefundModel } from './order-refund.model.js';

const toRefund = (row: OrderRefundModel): ISaleRefund => ({
  id: row.id as number,
  orderId: row.orderId,
  actorUserId: row.actorUserId,
  externalReference: row.externalReference,
  merchandiseVnd: row.merchandiseVnd,
  shippingVnd: row.shippingVnd,
  lineRefunds: row.lineRefunds,
  reason: row.reason,
  createdAt: row.createdAt as Date,
});

@Injectable()
export class SequelizeSaleRefundRepository implements ISaleRefundRepository {
  async add(refund: INewSaleRefund, transaction: ITransaction): Promise<ISaleRefund> {
    return toRefund(await OrderRefundModel.create({ ...refund }, { transaction: toSequelizeTransaction(transaction) }));
  }

  async findByReference(externalReference: string, transaction: ITransaction): Promise<ISaleRefund | null> {
    const row = await OrderRefundModel.findOne({
      where: where(fn('upper', col('external_reference')), externalReference.toUpperCase()),
      transaction: toSequelizeTransaction(transaction),
    });
    return row && toRefund(row);
  }

  async listOfOrder(orderId: number, transaction?: ITransaction): Promise<ISaleRefund[]> {
    const rows = await OrderRefundModel.findAll({
      where: { orderId },
      order: [['id', 'ASC']],
      ...(transaction && { transaction: toSequelizeTransaction(transaction) }),
    });
    return rows.map(toRefund);
  }
}
