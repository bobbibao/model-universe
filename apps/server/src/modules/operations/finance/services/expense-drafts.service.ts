import { Injectable } from '@nestjs/common';
import type { Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { ConflictError, InvalidRequestError, NotFoundError } from '#common/domain/errors.js';
import type { ExpenseDraftDto, ExpenseDto, PayExpenseDraftDto, SaveExpenseDraftDto } from '../dto/expense.dto.js';
import { CostTypeModel } from '../models/cost-type.model.js';
import { ExpenseDraftModel } from '../models/expense-draft.model.js';
import { expenseAmountVnd } from '../policies/expense.policy.js';
import { ExpensesService } from './expenses.service.js';

const toDraft = (row: ExpenseDraftModel, type: CostTypeModel): ExpenseDraftDto => {
  const [quantity, unitCostVnd] = [Number(row.quantity), Number(row.unitCostVnd)];
  return {
    id: row.id as number,
    costTypeId: row.costTypeId,
    orderId: row.orderId,
    name: type.name,
    category: type.category,
    unit: type.unit,
    quantity,
    unitCostVnd,
    amountVnd: expenseAmountVnd(type.basis, quantity, unitCostVnd),
    plannedOn: row.plannedOn,
    documentCode: row.documentCode,
    note: row.note,
    recordedByUserId: row.actorUserId,
    version: row.version,
  };
};

/** What the shop still has to pay. No report counts it before it is paid. */
@Injectable()
export class ExpenseDraftsService {
  constructor(
    private readonly sequelize: Sequelize,
    private readonly expenses: ExpensesService,
  ) {}

  /** Those that wait, the first to pay on top. */
  async list(): Promise<ExpenseDraftDto[]> {
    const rows = await ExpenseDraftModel.findAll({
      where: { expenseId: null, removedAt: null },
      order: [
        ['plannedOn', 'ASC'],
        ['id', 'ASC'],
      ],
    });
    const types = await CostTypeModel.findAll({ where: { id: rows.map(({ costTypeId }) => costTypeId) } });
    return rows.flatMap((row) => {
      const type = types.find(({ id }) => id === row.costTypeId);
      return type ? [toDraft(row, type)] : [];
    });
  }

  add(draft: SaveExpenseDraftDto, actorUserId: number): Promise<ExpenseDraftDto> {
    return this.sequelize.transaction(async (transaction) => {
      const type = await CostTypeModel.findByPk(draft.costTypeId, { transaction });
      if (!type?.isActive || type.deletedAt)
        throw new InvalidRequestError('Choose a cost type that is in use.', { reason: 'COST_TYPE_UNAVAILABLE' });
      await this.expenses.assertOrder(type, draft.orderId, transaction);
      const unitCostVnd = draft.unitCostVnd ?? Number(type.unitCostVnd);
      expenseAmountVnd(type.basis, draft.quantity, unitCostVnd);
      return toDraft(
        await ExpenseDraftModel.create({ ...draft, unitCostVnd, version: 1, actorUserId }, { transaction }),
        type,
      );
    });
  }

  /** It is paid now: writes the entry of the books, once. */
  pay(
    id: number,
    { expectedVersion, paidOn, ...payment }: PayExpenseDraftDto,
    actorUserId: number,
  ): Promise<ExpenseDto> {
    return this.sequelize.transaction(async (transaction) => {
      const draft = await this.lock(id, expectedVersion, transaction);
      const { costTypeId, orderId, documentCode, note } = draft;
      const entry = await this.expenses.record(
        {
          ...{ costTypeId, orderId, documentCode, note, ...payment, incurredOn: paidOn },
          ...{ quantity: Number(draft.quantity), unitCostVnd: Number(draft.unitCostVnd) },
        },
        { actorUserId, requestKey: `expense_draft:${id}` },
        transaction,
      );
      await draft.update({ expenseId: entry.id, version: expectedVersion + 1 }, { transaction });
      return entry;
    });
  }

  remove(id: number, expectedVersion: number): Promise<void> {
    return this.sequelize.transaction(async (transaction) => {
      const draft = await this.lock(id, expectedVersion, transaction);
      await draft.update({ removedAt: new Date(), version: expectedVersion + 1 }, { transaction });
    });
  }

  private async lock(id: number, expectedVersion: number, transaction: Transaction): Promise<ExpenseDraftModel> {
    const draft = await ExpenseDraftModel.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!draft || draft.removedAt) throw new NotFoundError('The planned expense was not found.');
    if (draft.expenseId !== null)
      throw new ConflictError('This expense is paid already.', { reason: 'EXPENSE_ALREADY_PAID' });
    if (draft.version !== expectedVersion)
      throw new ConflictError('The planned expense changed. Load it again.', { reason: 'EXPENSE_DRAFT_CHANGED' });
    return draft;
  }
}
