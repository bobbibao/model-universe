import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { RefundsFacade } from '../../../../refunds/index.js';
import { type IOrderReader, ORDER_READER, type OrderTab } from '../../ports/order.reader.interface.js';
import { ReturnRegistry } from '../../services/return.registry.js';
import { CountOwnOrdersQuery, type OrderCounts } from './count-own-orders.query.js';

@QueryHandler(CountOwnOrdersQuery)
export class CountOwnOrdersHandler implements IQueryHandler<CountOwnOrdersQuery> {
  constructor(
    @Inject(ORDER_READER) private readonly orders: IOrderReader,
    private readonly refunds: RefundsFacade,
    private readonly returns: ReturnRegistry,
  ) {}

  async execute({ customerUserId }: CountOwnOrdersQuery): Promise<OrderCounts> {
    const count = (tab: OrderTab) => this.orders.countOfCustomer(customerUserId, tab);
    const [all, toPay, toShip, shipping, returns] = await Promise.all([
      count('all'),
      count('to_pay'),
      count('to_ship'),
      count('shipping'),
      this.countOpen(customerUserId),
    ]);
    return { all, to_pay: toPay, to_ship: toShip, shipping, returns };
  }

  private async countOpen(customerUserId: number): Promise<number> {
    const cancelled = await this.orders.listCancelled(customerUserId);
    const owed = cancelled.filter(({ owedVnd }) => owedVnd > 0).map(({ id }) => id);
    const paidBack = new Set(
      (await this.refunds.listOfOrders(owed))
        .filter(({ status }) => status === 'completed')
        .map(({ entityId }) => entityId),
    );
    const open = cancelled.filter(
      ({ id, owedVnd, awaitsAnswer }) => awaitsAnswer || (owedVnd > 0 && !paidBack.has(id)),
    );
    const returned = (await this.returns.listOrdersOf(customerUserId)).filter(({ isWaiting }) => isWaiting);
    return new Set([...open.map(({ id }) => id), ...returned.map(({ orderId }) => orderId)]).size;
  }
}
