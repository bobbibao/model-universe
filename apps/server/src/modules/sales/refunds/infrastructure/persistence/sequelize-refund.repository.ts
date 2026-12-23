import { Injectable } from '@nestjs/common';
import { Op, QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { nextId } from '#database/next-id.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IRefundRepository } from '../../application/ports/refund.repository.interface.js';
import {
  type IBankPayout,
  type IRefundProps,
  PENDING_REFUND_STATUSES,
  Refund,
  type RefundPurpose,
  type RefundStatus,
} from '../../domain/refund.entity.js';
import { REFUND_TO_SOURCE_POLICY } from '../../domain/refund-to-source.policy.js';
import { type IMoneyOperationDetails, MoneyOperationModel } from './money-operation.model.js';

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
    paidFrom: details.source ?? null,
    autoApproval: details.autoApproval ?? null,
    payout: details.payout ?? null,
  });
};

type StoredDetails = Pick<
  IRefundProps,
  'reason' | 'account' | 'accountHash' | 'history' | 'paidFrom' | 'autoApproval' | 'payout'
>;
/** Leaves out what a refund does not have. */
const toDetails = (props: StoredDetails): IMoneyOperationDetails => ({
  reason: props.reason,
  account: props.account,
  accountHash: props.accountHash,
  history: props.history,
  ...(props.paidFrom && { source: props.paidFrom }),
  ...(props.autoApproval && { autoApproval: props.autoApproval }),
  ...(props.payout && { payout: props.payout }),
});

@Injectable()
export class SequelizeRefundRepository implements IRefundRepository {
  constructor(private readonly sequelize: Sequelize) {}

  nextId(transaction: ITransaction): Promise<number> {
    return nextId(this.sequelize, 'refunds.money_operation', transaction);
  }

  async add({ props }: Refund, transaction: ITransaction): Promise<void> {
    await MoneyOperationModel.create(
      {
        id: props.id,
        version: props.version,
        purpose: props.purpose,
        entityId: props.entityId,
        amountVnd: props.amountVnd,
        requestKey: props.requestKey,
        requestDigest: props.requestDigest,
        requestedByUserId: props.requestedByUserId,
        createdAt: props.createdAt,
        status: props.status,
        details: toDetails(props),
      },
      { transaction: toSequelizeTransaction(transaction) },
    );
  }

  async find(id: number, transaction?: ITransaction): Promise<Refund | null> {
    const row = await MoneyOperationModel.findByPk(id, {
      transaction: transaction ? toSequelizeTransaction(transaction) : null,
    });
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

  async listOf(purpose: RefundPurpose, entityIds: readonly number[]): Promise<Refund[]> {
    const rows = await MoneyOperationModel.findAll({
      where: { purpose, entityId: { [Op.in]: [...entityIds] } },
      order: [['id', 'DESC']],
    });
    return rows.map(toRefund);
  }

  async listStatuses(purpose: RefundPurpose, entityId: number, transaction: ITransaction): Promise<RefundStatus[]> {
    const rows = await MoneyOperationModel.findAll({
      where: { purpose, entityId },
      attributes: ['status'],
      transaction: toSequelizeTransaction(transaction),
    });
    return rows.map(({ status }) => status);
  }

  async withoutRefund(purpose: RefundPurpose, entityIds: readonly number[]): Promise<number[]> {
    const rows = await MoneyOperationModel.findAll({
      where: { purpose, entityId: { [Op.in]: [...entityIds] } },
      attributes: ['entityId'],
    });
    const refunded = new Set(rows.map(({ entityId }) => entityId));
    return entityIds.filter((id) => !refunded.has(id));
  }

  async listUnsentAutomatic(limit: number): Promise<Refund[]> {
    const rows = await MoneyOperationModel.findAll({
      where: {
        status: 'approved',
        approvedByUserId: null,
        'details.autoApproval.policy': { [Op.ne]: null },
        'details.payout.referenceId': null,
      },
      order: [['id', 'ASC']],
      limit,
    });
    return rows.map(toRefund);
  }

  async listUnconfirmedPayouts(limit: number): Promise<Refund[]> {
    const rows = await MoneyOperationModel.findAll({
      where: { status: 'approved', 'details.payout.referenceId': { [Op.ne]: null } },
      order: [['updatedAt', 'ASC']],
      limit,
    });
    return rows.map(toRefund);
  }

  async lockRefundsToSource(transaction: ITransaction): Promise<void> {
    await this.sequelize.query(`SELECT pg_advisory_xact_lock(hashtext('refund_to_source'))`, {
      type: QueryTypes.SELECT,
      transaction: toSequelizeTransaction(transaction),
    });
  }

  async automaticVnd(since: Date, transaction: ITransaction): Promise<number> {
    const sum = MoneyOperationModel.sum('amountVnd', {
      where: {
        createdAt: { [Op.gte]: since },
        status: { [Op.ne]: 'rejected' },
        'details.autoApproval.policy': REFUND_TO_SOURCE_POLICY.version,
      },
      transaction: toSequelizeTransaction(transaction),
    });
    // Without rows it is null, whatever its type says.
    return (await sum) || 0;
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
        // The approval of the policy can be taken back.
        details: { ...row.details, autoApproval: undefined, ...toDetails(props) },
      },
      { transaction: toSequelizeTransaction(transaction) },
    );
  }

  private lock(id: number, transaction: ITransaction): Promise<MoneyOperationModel | null> {
    const inTransaction = toSequelizeTransaction(transaction);
    return MoneyOperationModel.findByPk(id, { transaction: inTransaction, lock: inTransaction.LOCK.UPDATE });
  }
}
