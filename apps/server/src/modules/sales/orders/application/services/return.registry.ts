import { Injectable } from '@nestjs/common';
import type { IOrderReturns, IReturnedOrder } from '../ports/order-returns.interface.js';

/** Returns know orders, so orders cannot know returns: they introduce themselves when the server starts. */
@Injectable()
export class ReturnRegistry implements IOrderReturns {
  private source: IOrderReturns | null = null;

  register(source: IOrderReturns): void {
    this.source = source;
  }

  listOrdersOf(customerUserId: number): Promise<readonly IReturnedOrder[]> {
    if (!this.source) throw new Error('No module knows the returns of orders.');
    return this.source.listOrdersOf(customerUserId);
  }
}
