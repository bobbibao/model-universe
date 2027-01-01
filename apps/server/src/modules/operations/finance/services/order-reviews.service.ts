import { Inject, Injectable } from '@nestjs/common';
import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import type { IPeriod } from '#common/domain/period.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import { StockFacade } from '../../../catalog/inventory/index.js';
import { type IBookedOrder, OrdersFacade } from '../../../sales/orders/index.js';
import { type IBookedWaybill, ShippingFacade } from '../../../sales/shipping/index.js';
import type { ExpenseDto } from '../dto/expense.dto.js';
import { ExpensesService } from './expenses.service.js';
import type { OrderReviewDto, ReviewOrderDto } from '../dto/order-review.dto.js';
import { OrderReviewModel } from '../models/order-review.model.js';
import { assertCostsKnown, assertCoversOrder, stockCostOf } from '../policies/order-review.policy.js';

interface ICostedOrder extends Omit<IBookedOrder, 'items'> {
  readonly items: readonly (IBookedOrder['items'][number] & { readonly stockCostVnd: number | null })[];
}

export interface IReviewedOrder extends ICostedOrder {
  readonly review: OrderReviewDto | null;
}

export interface IReviewedOrderDetail extends IReviewedOrder {
  readonly expenses: readonly ExpenseDto[];
  readonly reviews: readonly OrderReviewDto[];
  readonly shipments: readonly IBookedWaybill[];
}

const toReview = (row: OrderReviewModel): OrderReviewDto => ({
  version: row.version,
  items: [...row.items],
  costsReviewed: row.costsReviewed,
  note: row.note,
  reviewedByUserId: row.actorUserId,
  createdAt: (row.createdAt as Date).toISOString(),
});

/**
 * What the goods of each order cost by the stock, and as an admin checked it with the other costs. It never touches the order, its price or
 * stock.
 */
@Injectable()
export class OrderReviewsService {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    private readonly orders: OrdersFacade,
    private readonly shipping: ShippingFacade,
    private readonly stock: StockFacade,
    private readonly expenses: ExpensesService,
  ) {}

  async search(period: IPeriod, search: string, page: IPageRequest): Promise<IPage<IReviewedOrder>> {
    const found = await this.orders.searchBooked(period, search, page);
    const rows = await OrderReviewModel.findAll({
      where: { orderId: found.items.map(({ id }) => id) },
      order: [['version', 'ASC']],
    });
    const latest = new Map(rows.map((row) => [row.orderId, toReview(row)]));
    const orders = await this.withCosts(found.items);
    return { ...found, items: orders.map((order) => ({ ...order, review: latest.get(order.id) ?? null })) };
  }

  async get(orderId: number): Promise<IReviewedOrderDetail> {
    const booked = await this.orders.findBooked(orderId);
    const [order] = await this.withCosts(booked ? [booked] : []);
    if (!order) throw new NotFoundError('The order was not found.');
    const [expenses, rows, shipments] = await Promise.all([
      this.expenses.listOfOrder(orderId),
      OrderReviewModel.findAll({ where: { orderId }, order: [['version', 'DESC']] }),
      this.shipping.listBooked(orderId),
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
      if (review.costsReviewed) {
        const costs = await this.stock.costsOfOrders([orderId], unit);
        const lines = order.lines.map((line) => ({ id: line.id, stockCostVnd: stockCostOf(orderId, line, costs) }));
        assertCostsKnown(review.items, lines);
      }
      return toReview(
        await OrderReviewModel.create(
          { ...review, orderId, version: expectedVersion + 1, actorUserId },
          { transaction },
        ),
      );
    });
  }

  private async withCosts(orders: readonly IBookedOrder[]): Promise<ICostedOrder[]> {
    const costs = await this.stock.costsOfOrders(orders.map(({ id }) => id));
    return orders.map((order) => ({
      ...order,
      items: order.items.map((line) => ({ ...line, stockCostVnd: stockCostOf(order.id, line, costs) })),
    }));
  }
}
