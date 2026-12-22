import { Injectable } from '@nestjs/common';
import { Op } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { nextId } from '#platform/database/next-id.js';
import { toSequelizeTransaction } from '#platform/database/sequelize-transaction.js';
import type { IRefundRepository } from '../../application/ports/refund.repository.interface.js';
import { type IBankPayout, PENDING_REFUND_STATUSES, Refund, type RefundPurpose } from '../../domain/refund.js';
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
    requestKey: row.requestKey,
    requestDigest: row.requestDigest,
    reason: details.reason,
    account: details.account,
    accountHash: details.accountHash,
    externalReference: row.providerReference,
    eventId: row.providerEventKey,
    createdAt: row.createdAt as Date,
    completedAt: row.completedAt,
    history: details.history,
  });
};

@Injectable()
export class SequelizeRefundRepository implements IRefundRepository {
  constructor(private readonly sequelize: Sequelize) {}

  nextId(transaction: ITransaction): Promise<number> {
    return nextId(this.sequelize, 'payments.money_operation', transaction);
  }

  async add({ props }: Refund, transaction: ITransaction): Promise<void> {
    const { reason, account, accountHash, history, externalReference, eventId, ...columns } = props;
    await MoneyOperationModel.create(
      {
        ...columns,
        providerReference: externalReference,
        providerEventKey: eventId,
        details: { reason, account, accountHash, history },
      },
      { transaction: toSequelizeTransaction(transaction) },
    );
  }

  async find(id: number): Promise<Refund | null> {
    const row = await MoneyOperationModel.findByPk(id);
    return row && toRefund(row);
  }

  async findByRequestKey(requestKey: string, transaction: ITransaction): Promise<Refund | null> {
    const row = await MoneyOperationModel.findOne({
      where: { requestKey },
      transaction: toSequelizeTransaction(transaction),
    });
    return row && toRefund(row);
  }

  async list({ before, limit }: { readonly before?: number | undefined; readonly limit: number }): Promise<Refund[]> {
    const rows = await MoneyOperationModel.findAll({
      where: before === undefined ? {} : { id: { [Op.lt]: before } },
      order: [['id', 'DESC']],
      limit,
    });
    return rows.map(toRefund);
  }

  async lockById(id: number, transaction: ITransaction): Promise<Refund | null> {
    const row = await this.lock(id, transaction);
    return row && toRefund(row);
  }

  async pendingVnd(purpose: RefundPurpose, entityId: number, transaction: ITransaction): Promise<number> {
    const sum = MoneyOperationModel.sum('amountVnd', {
      where: { purpose, entityId, status: { [Op.in]: [...PENDING_REFUND_STATUSES] } },
      transaction: toSequelizeTransaction(transaction),
    });
    // Without rows it is null, whatever its type says.
    return (await sum) || 0;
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
