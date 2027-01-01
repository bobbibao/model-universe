import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type { IOrder, IOrderLine, OrderStatus } from '../../domain/order.entity.js';

/** An order without its customer: nothing here says who bought it, where it went or what anybody wrote about it. */
export interface IOrderFigures extends Pick<
  IOrder,
  'createdAt' | 'deliveredAt' | 'id' | 'paymentStatus' | 'status' | 'totalVnd'
> {
  readonly lines: readonly Pick<IOrderLine, 'productId' | 'productName' | 'quantity' | 'unitPriceVnd'>[];
}

/** Nothing in it finds a customer: whoever may only see figures must not learn a name by guessing it. */
export interface IOrderFiguresFilter {
  readonly statuses?: readonly OrderStatus[] | undefined;
  /** Orders with this product. */
  readonly productId?: number | undefined;
  readonly placedAfter?: Date | undefined;
}

export interface IOrderFiguresReader {
  /** The newest first. */
  list(filter: IOrderFiguresFilter, page: IPageRequest): Promise<IPage<IOrderFigures>>;
  find(orderId: number): Promise<IOrderFigures | null>;
  /** Units of orders that did not leave the shop yet, by product; one without any is missing. */
  unitsToShip(productIds: readonly number[]): Promise<ReadonlyMap<number, number>>;
}

export const ORDER_FIGURES_READER = Symbol('ORDER_FIGURES_READER');
