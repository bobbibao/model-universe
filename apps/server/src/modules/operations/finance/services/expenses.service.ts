import { Injectable } from '@nestjs/common';
import { Op, type Transaction, type WhereOptions } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import { businessDay, businessTime } from '#common/domain/business-day.js';
import { ConflictError, InvalidRequestError, NotFoundError } from '#common/domain/errors.js';
import type { IPeriod } from '#common/domain/period.js';
import { type IKeyedRequest, requestIdentity } from '#common/domain/request-identity.js';
import { foldedContains } from '#database/folded-search.js';
import { OrdersFacade } from '../../../sales/orders/index.js';
import { PaymentsFacade } from '../../../sales/payments/index.js';
import { CostTypeModel } from '../models/cost-type.model.js';
import type {
  ExpenseDto,
  ListedExpenseDto,
  ListExpensesDto,
  RecordExpenseDto,
  ReverseExpenseDto,
} from '../dto/expense.dto.js';
import { ExpenseModel } from '../models/expense.model.js';
import { COST_CATEGORIES, costGroupOf, expenseAmountVnd } from '../policies/expense.policy.js';

/** A payment of the shop to a customer for a unit, as trade-in recorded it. */
export interface IBuybackPayment {
  readonly requestId: number;
  readonly amountVnd: number;
  readonly externalReference: string;
  readonly paidAt: Date;
  readonly actorUserId: number;
}

const BUYBACK_TYPE = {
  code: 'buyback',
  name: 'Thu mua mô hình của khách',
  category: 'PURCHASE',
  basis: 'ACTUAL',
  unit: 'lần',
} as const;

const toExpense = (row: ExpenseModel): ExpenseDto => ({
  id: row.id as number,
  costTypeId: row.costTypeId,
  typeVersion: row.typeVersion,
  orderId: row.orderId,
  name: row.nameSnapshot,
  category: row.categorySnapshot,
  group: costGroupOf(row.categorySnapshot),
  basis: row.basisSnapshot,
  unit: row.unitSnapshot,
  quantity: Number(row.quantity),
  unitCostVnd: Number(row.unitCostVnd),
  amountVnd: Number(row.amountVnd),
  incurredOn: businessDay(row.incurredAt),
  paymentMethod: row.paymentMethod,
  documentCode: row.documentCode,
  bankReference: row.bankReference,
  buybackRequestId: row.sourceType === 'buyback' ? row.sourceId : null,
  note: row.note,
  recordedByUserId: row.actorUserId,
  reversesId: row.reversesId,
  createdAt: (row.createdAt as Date).toISOString(),
});

const snapshotOf = (type: CostTypeModel) => ({
  costTypeId: type.id as number,
  typeVersion: type.version,
  nameSnapshot: type.name,
  categorySnapshot: type.category,
  basisSnapshot: type.basis,
  unitSnapshot: type.unit,
});

/** So that the day stays the same wherever somebody reads it. */
const noonOf = (day: string): Date => businessTime(day, '12:00');

/** The books of what the shop spent. Nothing is changed or deleted: a mistake is taken back by an opposite entry. */
@Injectable()
export class ExpensesService {
  constructor(
    private readonly sequelize: Sequelize,
    private readonly orders: OrdersFacade,
    private readonly payments: PaymentsFacade,
  ) {}

  /** The entries of these days, the newest first. */
  async list(
    { startsAt, endsAt }: IPeriod,
    { page, perPage }: IPageRequest,
    filter: Partial<Pick<ListExpensesDto, 'group' | 'category' | 'paymentMethod' | 'recordedByUserId' | 'q'>> = {},
  ): Promise<IPage<ListedExpenseDto>> {
    const { group, category, paymentMethod, recordedByUserId, q } = filter;
    const categories = COST_CATEGORIES.filter(
      (known) => (!group || costGroupOf(known) === group) && (!category || known === category),
    );
    const conditions: WhereOptions[] = [
      { incurredAt: { [Op.gte]: startsAt, [Op.lt]: endsAt }, categorySnapshot: categories },
      ...(paymentMethod ? [{ paymentMethod }] : []),
      ...(recordedByUserId ? [{ actorUserId: recordedByUserId }] : []),
      ...(q ? [foldedContains(['name_snapshot', 'note', 'document_code'], q)] : []),
    ];
    const { rows, count: total } = await ExpenseModel.findAndCountAll({
      where: { [Op.and]: conditions },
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

  record(expense: RecordExpenseDto, request: IKeyedRequest, transaction?: Transaction): Promise<ExpenseDto> {
    return this.inTransaction(transaction, async (current) => {
      if (expense.bankReference) await this.payments.lockReference(expense.bankReference, current);
      // The lock makes the same request sent twice wait here for the first one, and keeps the price as it is.
      const type = await CostTypeModel.findByPk(expense.costTypeId, {
        transaction: current,
        lock: current.LOCK.UPDATE,
      });
      const entry = { ...requestIdentity(request, expense), actorUserId: request.actorUserId };
      const known = await this.findKnown(entry, current);
      if (known) return toExpense(known);

      if (!type?.isActive || type.deletedAt)
        throw new InvalidRequestError('Choose a cost type that is in use.', { reason: 'COST_TYPE_UNAVAILABLE' });
      if (expense.expectedTypeVersion !== undefined && expense.expectedTypeVersion !== type.version)
        throw new ConflictError('The price or unit changed. Load the cost type again.', {
          reason: 'COST_TYPE_CHANGED',
        });
      const { orderId, quantity, bankReference, paymentMethod, documentCode, note } = expense;
      const unitCostVnd = expense.unitCostVnd ?? Number(type.unitCostVnd);
      const amountVnd = expenseAmountVnd(type.basis, quantity, unitCostVnd);
      await this.assertOrder(type, orderId, current);
      if (bankReference && (await this.payments.isRecorded(bankReference, current)))
        throw new ConflictError('This bank reference belongs to a payment that is booked already.', {
          reason: 'PAYMENT_REFERENCE_REUSED',
        });

      const row = await ExpenseModel.create(
        {
          ...entry,
          ...snapshotOf(type),
          ...{ orderId, quantity, unitCostVnd, amountVnd, paymentMethod, documentCode, bankReference, note },
          incurredAt: noonOf(expense.incurredOn),
        },
        { transaction: current },
      );
      return toExpense(row);
    });
  }

  /**
   * The unit is paid already, so this never refuses: not when an admin took the type off the list, and the same payment
   * again finds its entry.
   */
  bookBuyback(payment: IBuybackPayment): Promise<ExpenseDto> {
    const { requestId, amountVnd, externalReference, paidAt, actorUserId } = payment;
    // The shop pays for a request once.
    const source = { sourceType: 'buyback', sourceId: requestId };
    return this.sequelize.transaction(async (transaction) => {
      await CostTypeModel.bulkCreate([{ ...BUYBACK_TYPE, unitCostVnd: 0, isActive: true, version: 1 }], {
        ignoreDuplicates: true,
        transaction,
      });
      const { code, name } = BUYBACK_TYPE;
      const type = await CostTypeModel.findOne({
        // An admin may have had a type of this name before.
        where: { [Op.or]: [{ code }, { name, deletedAt: null }] },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      if (!type) throw new Error('The cost type of buybacks is missing.');
      const known = await ExpenseModel.findOne({ where: { ...source, reversesId: null }, transaction });
      if (known) return toExpense(known);
      const row = await ExpenseModel.create(
        {
          ...requestIdentity({ actorUserId, requestKey: `buyback:${requestId}` }, payment),
          ...{ ...snapshotOf(type), categorySnapshot: BUYBACK_TYPE.category, basisSnapshot: BUYBACK_TYPE.basis },
          ...{ ...source, bankReference: externalReference },
          ...{ quantity: 1, unitCostVnd: amountVnd, amountVnd, paymentMethod: 'BANK_TRANSFER' },
          ...{ orderId: null, incurredAt: paidAt, note: `Yêu cầu thu mua #${requestId}`, actorUserId },
        },
        { transaction },
      );
      return toExpense(row);
    });
  }

  /** Takes an entry back: on its own day when it was a mistake, or on the day the money came back. */
  reverse(id: number, { note, incurredOn }: ReverseExpenseDto, request: IKeyedRequest): Promise<ExpenseDto> {
    return this.sequelize.transaction(async (transaction) => {
      const original = await ExpenseModel.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!original) throw new NotFoundError('The expense was not found.');
      const content = { reversesId: id, note, ...(incurredOn && { incurredOn }) };
      const entry = { ...requestIdentity(request, content), note, actorUserId: request.actorUserId };
      const known = await this.findKnown(entry, transaction);
      if (known) return toExpense(known);

      if (original.reversesId !== null)
        throw new InvalidRequestError('Only an original entry can be taken back.', { reason: 'EXPENSE_IS_REVERSAL' });
      if (await ExpenseModel.findOne({ attributes: ['id'], where: { reversesId: id }, transaction }))
        throw new ConflictError('The expense was taken back already.', { reason: 'EXPENSE_ALREADY_REVERSED' });
      if (incurredOn && incurredOn < businessDay(original.incurredAt))
        throw new InvalidRequestError('An expense is taken back on its day or later.', {
          reason: 'REVERSAL_BEFORE_ENTRY',
        });

      const { costTypeId, typeVersion, nameSnapshot, categorySnapshot, basisSnapshot, unitSnapshot } = original;
      const { orderId, paymentMethod, documentCode, sourceType, sourceId } = original;
      const row = await ExpenseModel.create(
        {
          ...entry,
          ...{ costTypeId, typeVersion, nameSnapshot, categorySnapshot, basisSnapshot, unitSnapshot },
          ...{ orderId, paymentMethod, documentCode, sourceType, sourceId, reversesId: id },
          incurredAt: incurredOn ? noonOf(incurredOn) : original.incurredAt,
          quantity: -Number(original.quantity),
          unitCostVnd: Number(original.unitCostVnd),
          amountVnd: -Number(original.amountVnd),
        },
        { transaction },
      );
      return toExpense(row);
    });
  }

  /** A cost per order names one, and it exists. */
  async assertOrder({ basis }: CostTypeModel, orderId: number | null, transaction: Transaction): Promise<void> {
    if (basis === 'ORDER' && orderId === null)
      throw new InvalidRequestError('This cost belongs to an order: name it.', { reason: 'ORDER_REQUIRED' });
    if (orderId !== null && !(await this.orders.find(orderId, transaction)))
      throw new NotFoundError('The order was not found.');
  }

  private inTransaction<T>(given: Transaction | undefined, work: (current: Transaction) => Promise<T>): Promise<T> {
    return given ? work(given) : this.sequelize.transaction(work);
  }

  private async findKnown(
    { requestKey, requestDigest }: ReturnType<typeof requestIdentity>,
    transaction: Transaction,
  ): Promise<ExpenseModel | null> {
    const known = await ExpenseModel.findOne({ where: { requestKey }, transaction });
    if (known && known.requestDigest !== requestDigest)
      throw new ConflictError('This key was used for another expense.', { reason: 'REQUEST_KEY_REUSED' });
    return known;
  }
}
