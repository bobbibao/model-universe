import { Inject, Injectable } from '@nestjs/common';
import type { ICustomerPurchases, IPurchaseSource } from '../../../../customers/identity/index.js';
import { type IOrderReader, ORDER_READER } from '../ports/order.reader.interface.js';

/** Tells identity who bought and how often. */
@Injectable()
export class OrderPurchaseSource implements IPurchaseSource {
  constructor(@Inject(ORDER_READER) private readonly orders: IOrderReader) {}

  find(userIds: readonly number[]): Promise<ICustomerPurchases[]> {
    return this.orders.listPurchases(userIds);
  }

  listBuyers(request: Parameters<IPurchaseSource['listBuyers']>[0]): ReturnType<IPurchaseSource['listBuyers']> {
    return this.orders.listBuyers(request);
  }
}
