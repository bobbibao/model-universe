import { Injectable } from '@nestjs/common';
import { Op, UniqueConstraintError } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { omit } from '#common/domain/omit.js';
import { nextId } from '#database/next-id.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  INewDisposalEntry,
  INewPawnPayment,
  IPawnRepository,
  IRecordedDisposalEntry,
  IRecordedPawnPayment,
} from '../../../application/pawns/ports/pawn.repository.interface.js';
import type { INewRequestEvent, IRequestEvent } from '../../../application/shared/ports/request-event.interface.js';
import type { IDisposalStatement } from '../../../domain/pawns/pawn-disposal.policy.js';
import { type IPawnProps, Pawn, RUNNING } from '../../../domain/pawns/pawn.entity.js';
import { PawnContractModel } from './pawn-contract.model.js';
import { PawnDisposalEntryModel } from './pawn-disposal-entry.model.js';
import { PawnEventModel } from './pawn-event.model.js';
import { PawnPaymentModel } from './pawn-payment.model.js';
import { lockRequestKey, NEWEST_FIRST, optionally, PAGE_SIZE } from '../shared/request-queries.js';

/** Namespace of the advisory locks on request keys; today's shop uses the same one. */
const REQUEST_KEY_LOCK = 836_211;

const toPawn = (row: PawnContractModel): Pawn =>
  Pawn.restore(omit(row.get({ plain: true }) as IPawnProps & { readonly updatedAt: Date }, 'updatedAt'));

const toPayment = (row: PawnPaymentModel): IRecordedPawnPayment => {
  const { extensionRequestId } = row.metadata;
  return {
    id: row.id as number,
    pawnContractId: row.pawnContractId,
    actorUserId: row.actorUserId,
    kind: row.kind,
    amountVnd: Number(row.amountVnd),
    principalVnd: Number(row.principalVnd),
    interestVnd: Number(row.interestVnd),
    creditAppliedVnd: Number(row.creditAppliedVnd),
    extensionRequestId: typeof extensionRequestId === 'string' ? extensionRequestId : null,
    externalReference: row.externalReference,
    reason: row.reason,
    createdAt: row.createdAt as Date,
  };
};

const toEntry = (row: PawnDisposalEntryModel): IRecordedDisposalEntry => ({
  id: row.id as number,
  pawnContractId: row.pawnContractId,
  kind: row.kind,
  amountVnd: Number(row.amountVnd),
  costsVnd: Number(row.costsVnd),
  orderItemId: row.orderItemId,
  externalReference: row.externalReference,
  statement: row.statement,
  createdAt: row.createdAt as Date,
});

@Injectable()
export class SequelizePawnRepository implements IPawnRepository {
  constructor(private readonly sequelize: Sequelize) {}

  nextId(transaction: ITransaction): Promise<number> {
    return nextId(this.sequelize, 'trade_in.pawn_contract', transaction);
  }

  async findByKey(userId: number, requestKey: string, transaction: ITransaction): Promise<Pawn | null> {
    await lockRequestKey(this.sequelize, REQUEST_KEY_LOCK, { userId, requestKey }, transaction);
    const row = await PawnContractModel.findOne({ where: { userId, requestKey }, ...optionally(transaction) });
    return row && toPawn(row);
  }

  async add(pawn: Pawn, transaction: ITransaction): Promise<void> {
    await PawnContractModel.create({ ...pawn.props }, optionally(transaction));
  }

  async find(id: number): Promise<Pawn | null> {
    const row = await PawnContractModel.findByPk(id);
    return row && toPawn(row);
  }

  async lock(id: number, transaction: ITransaction): Promise<Pawn | null> {
    const inTransaction = toSequelizeTransaction(transaction);
    const row = await PawnContractModel.findByPk(id, { transaction: inTransaction, lock: inTransaction.LOCK.UPDATE });
    return row && toPawn(row);
  }

  async save(pawn: Pawn, transaction: ITransaction): Promise<void> {
    try {
      await PawnContractModel.update(omit(pawn.props, 'id', 'createdAt'), {
        where: { id: pawn.props.id },
        ...optionally(transaction),
      });
    } catch (error) {
      if (error instanceof UniqueConstraintError)
        throw new ConflictError('This contract or custody reference belongs to another unit.');
      throw error;
    }
  }

  async list(userId?: number): Promise<Pawn[]> {
    const rows = await PawnContractModel.findAll({
      where: userId === undefined ? {} : { userId },
      order: NEWEST_FIRST,
      limit: PAGE_SIZE,
    });
    return rows.map(toPawn);
  }

  async listDue(before: Date): Promise<number[]> {
    const rows = await PawnContractModel.findAll({
      attributes: ['id'],
      where: { status: [...RUNNING], dueAt: { [Op.lte]: before } },
      order: [['id', 'ASC']],
    });
    return rows.map(({ id }) => id as number);
  }

  async hasDisposedUnit(productIds: readonly number[], transaction: ITransaction): Promise<boolean> {
    const disposed = await PawnContractModel.count({
      where: { productId: [...productIds], status: 'disposed' },
      ...optionally(transaction),
    });
    return disposed > 0;
  }

  async addEvent({ requestId, ...event }: INewRequestEvent, transaction: ITransaction): Promise<void> {
    await PawnEventModel.create({ ...event, pawnContractId: requestId }, optionally(transaction));
  }

  async listEvents(pawnContractId: number, transaction?: ITransaction): Promise<IRequestEvent[]> {
    const rows = await PawnEventModel.findAll({
      where: { pawnContractId },
      order: [['id', 'ASC']],
      ...optionally(transaction),
    });
    return rows.map(({ id, actorUserId, action, details, createdAt }) => ({
      id: id as number,
      requestId: pawnContractId,
      actorUserId,
      action,
      details,
      createdAt: createdAt as Date,
    }));
  }

  async listSignatureIds(pawnContractId: number, transaction: ITransaction): Promise<number[]> {
    const rows = await PawnEventModel.findAll({
      where: { pawnContractId, action: 'disposal_accepted' },
      order: [['id', 'ASC']],
      ...optionally(transaction),
    });
    return rows.flatMap(({ details }) => {
      const { statement } = details as { readonly statement?: IDisposalStatement };
      return statement?.signatureEvidenceIds ?? [];
    });
  }

  async addPayment(payment: INewPawnPayment, transaction: ITransaction): Promise<void> {
    await PawnPaymentModel.create({ ...payment }, optionally(transaction));
  }

  async listPayments(pawnContractId: number, transaction?: ITransaction): Promise<IRecordedPawnPayment[]> {
    const rows = await PawnPaymentModel.findAll({
      where: { pawnContractId },
      order: [['id', 'ASC']],
      ...optionally(transaction),
    });
    return rows.map(toPayment);
  }

  async findPayment(externalReference: string, transaction: ITransaction): Promise<IRecordedPawnPayment | null> {
    const row = await PawnPaymentModel.findOne({ where: { externalReference }, ...optionally(transaction) });
    return row && toPayment(row);
  }

  async addDisposalEntry(entry: INewDisposalEntry, transaction: ITransaction): Promise<void> {
    const { receiptId = null, prepaymentId = null } = entry.statement ?? {};
    await PawnDisposalEntryModel.create({ ...entry, receiptId, prepaymentId }, optionally(transaction));
  }

  async listDisposalEntries(pawnContractId: number, transaction?: ITransaction): Promise<IRecordedDisposalEntry[]> {
    const rows = await PawnDisposalEntryModel.findAll({
      where: { pawnContractId },
      order: [['id', 'ASC']],
      ...optionally(transaction),
    });
    return rows.map(toEntry);
  }

  async findDisposalEntry(
    externalReference: string,
    transaction: ITransaction,
  ): Promise<IRecordedDisposalEntry | null> {
    const row = await PawnDisposalEntryModel.findOne({ where: { externalReference }, ...optionally(transaction) });
    return row && toEntry(row);
  }
}
