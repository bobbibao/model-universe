import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Op, type Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import { businessDay, businessTime } from '#common/domain/business-day.js';
import { ConflictError, InvalidRequestError, NotFoundError } from '#common/domain/errors.js';
import type { IPeriod } from '#common/domain/period.js';
import { OrdersFacade } from '../../../sales/orders/index.js';
import { CostTypeModel } from '../models/cost-type.model.js';
import type { ExpenseDto, ListedExpenseDto, RecordExpenseDto } from '../dto/expense.dto.js';
import { ExpenseModel } from '../models/expense.model.js';
import { expenseAmountVnd } from '../policies/expense.policy.js';

/** Who records it, and the key of their request: the same request again finds its entry instead of adding one. */
export interface IExpenseRequest {
  readonly actorUserId: number;
  readonly requestKey: string;
}

const digestOf = (value: unknown): string => createHash('sha256').update(JSON.stringify(value)).digest('hex');

const toExpense = (row: ExpenseModel): ExpenseDto => ({
  id: row.id as number,
  costTypeId: row.costTypeId,
  typeVersion: row.typeVersion,
  orderId: row.orderId,
  name: row.nameSnapshot,
  category: row.categorySnapshot,
  basis: row.basisSnapshot,
  unit: row.unitSnapshot,
  quantity: Number(row.quantity),
  unitCostVnd: Number(row.unitCostVnd),
  amountVnd: Number(row.amountVnd),
  incurredOn: businessDay(row.incurredAt),
  note: row.note,
  recordedByUserId: row.actorUserId,
  reversesId: row.reversesId,
  createdAt: (row.createdAt as Date).toISOString(),
});

/** The books of what the shop spent. Nothing is changed or deleted: a mistake is taken back by an opposite entry. */
@Injectable()
export class ExpensesService {
  constructor(
    private readonly sequelize: Sequelize,
    private readonly orders: OrdersFacade,
  ) {}

  /** The entries of these days, the newest first. */
  async list({ startsAt, endsAt }: IPeriod, { page, perPage }: IPageRequest): Promise<IPage<ListedExpenseDto>> {
    const { rows, count: total } = await ExpenseModel.findAndCountAll({
      where: { incurredAt: { [Op.gte]: startsAt, [Op.lt]: endsAt } },
      order: [
        ['incurredAt', 'DESC'],
        ['id', 'DESC'],
      ],
      limit: perPage,
      offset: (page - 1) * perPage,
    });
    const reversals = await ExpenseModel.findAll({
      attributes: ['reversesId'],
      where: { reversesId: rows.map(({ id }) => id as number) },
    });
    const reversed = new Set(reversals.map(({ reversesId }) => reversesId));
    return {
      items: rows.map((row) => ({ ...toExpense(row), isReversed: reversed.has(row.id as number) })),
      page,
      perPage,
      total,
    };
  }

  /** What was spent on one order, the oldest first. */
  async listOfOrder(orderId: number): Promise<ExpenseDto[]> {
    return (await ExpenseModel.findAll({ where: { orderId }, order: [['id', 'ASC']] })).map(toExpense);
  }

  record(expense: RecordExpenseDto, request: IExpenseRequest): Promise<ExpenseDto> {
    return this.sequelize.transaction(async (transaction) => {
      // The lock makes the same request sent twice wait here for the first one, and keeps the price as it is.
      const type = await CostTypeModel.findByPk(expense.costTypeId, { transaction, lock: transaction.LOCK.UPDATE });
      const entry = { ...this.identityOf(request, expense), note: expense.note, actorUserId: request.actorUserId };
      const known = await this.findKnown(entry, transaction);
      if (known) return toExpense(known);

      if (!type?.isActive || type.deletedAt)
        throw new InvalidRequestError('Choose a cost type that is in use.', { reason: 'COST_TYPE_UNAVAILABLE' });
      if (expense.expectedTypeVersion !== undefined && expense.expectedTypeVersion !== type.version)
        throw new ConflictError('The price or unit changed. Load the cost type again.', {
          reason: 'COST_TYPE_CHANGED',
        });
      const { quantity, orderId } = expense;
      const unitCostVnd = expense.unitCostVnd ?? Number(type.unitCostVnd);
      const amountVnd = expenseAmountVnd(type.basis, quantity, unitCostVnd);
      if (type.basis === 'ORDER' && orderId === null)
        throw new InvalidRequestError('This cost belongs to an order: name it.', { reason: 'ORDER_REQUIRED' });
      if (orderId !== null && !(await this.orders.find(orderId, transaction)))
        throw new NotFoundError('The order was not found.');

      const row = await ExpenseModel.create(
        {
          ...entry,
          costTypeId: type.id as number,
          typeVersion: type.version,
          nameSnapshot: type.name,
          categorySnapshot: type.category,
          basisSnapshot: type.basis,
          unitSnapshot: type.unit,
          orderId,
          reversesId: null,
          // Noon, so that the day stays the same wherever somebody reads it.
          incurredAt: businessTime(expense.incurredOn, '12:00'),
          quantity,
          unitCostVnd,
          amountVnd,
        },
        { transaction },
      );
      return toExpense(row);
    });
  }

  /** Takes an entry back on the day it was booked, so that the period it belongs to becomes right. */
  reverse(id: number, note: string, request: IExpenseRequest): Promise<ExpenseDto> {
    return this.sequelize.transaction(async (transaction) => {
      const original = await ExpenseModel.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!original) throw new NotFoundError('The expense was not found.');
      const entry = { ...this.identityOf(request, { reversesId: id, note }), note, actorUserId: request.actorUserId };
      const known = await this.findKnown(entry, transaction);
      if (known) return toExpense(known);

      if (original.reversesId !== null)
        throw new InvalidRequestError('Only an original entry can be taken back.', { reason: 'EXPENSE_IS_REVERSAL' });
      if (await ExpenseModel.findOne({ attributes: ['id'], where: { reversesId: id }, transaction }))
        throw new ConflictError('The expense was taken back already.', { reason: 'EXPENSE_ALREADY_REVERSED' });

      const row = await ExpenseModel.create(
        {
          ...entry,
          costTypeId: original.costTypeId,
          typeVersion: original.typeVersion,
          nameSnapshot: original.nameSnapshot,
          categorySnapshot: original.categorySnapshot,
          basisSnapshot: original.basisSnapshot,
          unitSnapshot: original.unitSnapshot,
          orderId: original.orderId,
          reversesId: id,
          incurredAt: original.incurredAt,
          quantity: -Number(original.quantity),
          unitCostVnd: Number(original.unitCostVnd),
          amountVnd: -Number(original.amountVnd),
        },
        { transaction },
      );
      return toExpense(row);
    });
  }

  /** A key belongs to the person who sent it and can be longer than the column. */
  private identityOf({ actorUserId, requestKey }: IExpenseRequest, content: object) {
    return { requestKey: digestOf([actorUserId, requestKey]), requestDigest: digestOf(content) };
  }

  private async findKnown(
    { requestKey, requestDigest }: { readonly requestKey: string; readonly requestDigest: string },
    transaction: Transaction,
  ): Promise<ExpenseModel | null> {
    const known = await ExpenseModel.findOne({ where: { requestKey }, transaction });
    if (known && known.requestDigest !== requestDigest)
      throw new ConflictError('This key was used for another expense.', { reason: 'REQUEST_KEY_REUSED' });
    return known;
  }
}
