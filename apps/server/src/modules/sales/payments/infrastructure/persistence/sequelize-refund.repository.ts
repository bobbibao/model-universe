import { Injectable } from '@nestjs/common';
import { Op } from 'sequelize';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#platform/database/sequelize-transaction.js';
import type { IRefundRepository } from '../../application/ports/refund.repository.interface.js';
import { type IBankPayout, Refund } from '../../domain/refund.js';
import { MoneyOperationModel } from './money-operation.model.js';

const toRefund = (row: MoneyOperationModel): Refund => {
  const { version, purpose, entityId, amountVnd, status, requestedByUserId, approvedByUserId, details } = row;
  return Refund.restore({
    id: row.id as number,
    version,
    purpose,
    entityId,
    amountVnd: Number(amountVnd),
    status,
    requestedByUserId,
    approvedByUserId,
    reason: details.reason,
    accountHash: details.accountHash,
    externalReference: row.providerReference,
    eventId: row.providerEventKey,
    completedAt: row.completedAt,
    history: details.history,
  });
};

@Injectable()
export class SequelizeRefundRepository implements IRefundRepository {
  async find(id: number): Promise<Refund | null> {
    const row = await MoneyOperationModel.findByPk(id);
    return row && toRefund(row);
  }

  async lockById(id: number, transaction: ITransaction): Promise<Refund | null> {
    const row = await this.lock(id, transaction);
    return row && toRefund(row);
  }

  async isUsed(
    { externalReference, eventId }: Pick<IBankPayout, 'externalReference' | 'eventId'>,
    transaction: ITransaction,
  ): Promise<boolean> {
    const count = await MoneyOperationModel.count({
      where: { [Op.or]: [{ providerReference: externalReference }, { providerEventKey: eventId }] },
      transaction: toSequelizeTransaction(transaction),
    });
    return count > 0;
  }

  async save({ props }: Refund, transaction: ITransaction): Promise<void> {
    const row = await this.lock(props.id, transaction);
    if (!row) throw new Error(`Refund ${props.id} does not exist.`);
    await row.update(
      {
        status: props.status,
        version: props.version,
        approvedByUserId: props.approvedByUserId,
        providerReference: props.externalReference,
        providerEventKey: props.eventId,
        completedAt: props.completedAt,
        details: { ...row.details, history: props.history },
      },
      { transaction: toSequelizeTransaction(transaction) },
    );
  }

  private lock(id: number, transaction: ITransaction): Promise<MoneyOperationModel | null> {
    const inTransaction = toSequelizeTransaction(transaction);
    return MoneyOperationModel.findByPk(id, { transaction: inTransaction, lock: inTransaction.LOCK.UPDATE });
  }
}
