import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type { IPeriod } from '#common/domain/period.js';

/** A sale with the amounts the books need. */
export interface IBookedOrder {
  readonly id: number;
  readonly status: 'PROCESSING' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED';
  readonly salesChannel: 'WEBSITE' | 'COUNTER' | 'ASSISTED';
  readonly recipientName: string;
  readonly subtotalVnd: number;
  readonly discountVnd: number;
  readonly shippingFeeVnd: number;
  readonly shippingDiscountVnd: number;
  readonly taxVnd: number;
  readonly totalVnd: number;
  readonly createdAt: Date;
  readonly deliveredAt: Date | null;
  readonly items: readonly {
    readonly id: number;
    readonly productId: number;
    readonly productName: string;
    readonly quantity: number;
    readonly unitPriceVnd: number;
    /** `null` for a product of the shop itself. */
    readonly partnerId: number | null;
  }[];
}

/** Reads orders for the books: every amount of the sale and its lines in one look. */
export interface IOrderBooksReader {
  /** Orders placed in the period, the newest first; `search` is an order number or a part of the recipient's name. */
  search(period: IPeriod, search: string, page: IPageRequest): Promise<IPage<IBookedOrder>>;
  find(orderId: number): Promise<IBookedOrder | null>;
}

export const ORDER_BOOKS_READER = Symbol('ORDER_BOOKS_READER');
