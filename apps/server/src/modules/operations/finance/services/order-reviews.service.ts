import { Inject, Injectable } from '@nestjs/common';
import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import type { IPeriod } from '#common/domain/period.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import { OrdersFacade } from '../../../sales/orders/index.js';
import type { ExpenseDto } from '../dto/expense.dto.js';
import { ExpensesService } from './expenses.service.js';
import {
  type IBookedOrder,
  type IBookedShipment,
  type IOrderRecords,
  ORDER_RECORDS,
} from '../interfaces/order-records.interface.js';
import type { OrderReviewDto, ReviewOrderDto } from '../dto/order-review.dto.js';
import { OrderReviewModel } from '../models/order-review.model.js';
import { assertCoversOrder } from '../policies/order-review.policy.js';

export interface IReviewedOrder extends IBookedOrder {
  readonly review: OrderReviewDto | null;
}

export interface IReviewedOrderDetail extends IReviewedOrder {
  readonly expenses: readonly ExpenseDto[];
  readonly reviews: readonly OrderReviewDto[];
  readonly shipments: readonly IBookedShipment[];
}

const toReview = (row: OrderReviewModel): OrderReviewDto => ({
  version: row.version,
  items: [...row.items],
  costsReviewed: row.costsReviewed,
  note: row.note,
  reviewedByUserId: row.actorUserId,
  createdAt: (row.createdAt as Date).toISOString(),
});

/** What the goods of each order really cost, as an admin checked it. It never touches the order, its price or stock. */
@Injectable()
export class OrderReviewsService {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(ORDER_RECORDS) private readonly records: IOrderRecords,
    private readonly orders: OrdersFacade,
    private readonly expenses: ExpensesService,
  ) {}

  async search(period: IPeriod, search: string, page: IPageRequest): Promise<IPage<IReviewedOrder>> {
    const found = await this.records.search(period, search, page);
    const rows = await OrderReviewModel.findAll({
      where: { orderId: found.items.map(({ id }) => id) },
      order: [['version', 'ASC']],
    });
    const latest = new Map(rows.map((row) => [row.orderId, toReview(row)]));
    return { ...found, items: found.items.map((order) => ({ ...order, review: latest.get(order.id) ?? null })) };
  }

  async get(orderId: number): Promise<IReviewedOrderDetail> {
    const order = await this.records.find(orderId);
    if (!order) throw new NotFoundError('The order was not found.');
    const [expenses, rows, shipments] = await Promise.all([
      this.expenses.listOfOrder(orderId),
      OrderReviewModel.findAll({ where: { orderId }, order: [['version', 'DESC']] }),
      this.records.listShipments(orderId),
    ]);
    const reviews = rows.map(toReview);
    return { ...order, review: reviews[0] ?? null, expenses, reviews, shipments };
  }

  /** A new version beside the earlier ones. Sent again, it is refused: the version it expects is no longer the latest. */
  save(orderId: number, { expectedVersion, ...review }: ReviewOrderDto, actorUserId: number): Promise<OrderReviewDto> {
    return this.unitOfWork.run(async (unit) => {
      const order = (await this.orders.lock([orderId], unit)).get(orderId);
      if (!order) throw new NotFoundError('The order was not found.');
      const transaction = toSequelizeTransaction(unit);
      const latest = await OrderReviewModel.findOne({ where: { orderId }, order: [['version', 'DESC']], transaction });
      if (expectedVersion !== (latest?.version ?? 0))
        throw new ConflictError('The review changed. Load it again.', { reason: 'ORDER_REVIEW_CHANGED' });
      assertCoversOrder(review.items, order.lines);
      return toReview(
        await OrderReviewModel.create(
          { ...review, orderId, version: expectedVersion + 1, actorUserId },
          { transaction },
        ),
      );
    });
  }
}
