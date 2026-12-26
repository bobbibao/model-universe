import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { type IOrderReturns, OrdersFacade } from '../../../orders/index.js';
import { type IReturnRepository, RETURN_REPOSITORY } from '../ports/return.repository.interface.js';

/** Shows the orders with a return in the list the customer looks for them in. */
@Injectable()
export class OrderReturns implements IOrderReturns, OnModuleInit {
  constructor(
    @Inject(RETURN_REPOSITORY) private readonly returns: IReturnRepository,
    private readonly orders: OrdersFacade,
  ) {}

  onModuleInit(): void {
    this.orders.registerReturns(this);
  }

  listOrdersOf(customerUserId: number): ReturnType<IReturnRepository['listOrdersOf']> {
    return this.returns.listOrdersOf(customerUserId);
  }
}
