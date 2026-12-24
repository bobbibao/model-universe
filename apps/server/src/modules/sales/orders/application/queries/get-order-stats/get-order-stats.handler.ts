import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { type IOrderReader, type IOrderStats, ORDER_READER } from '../../ports/order.reader.interface.js';
import { GetOrderStatsQuery } from './get-order-stats.query.js';

@QueryHandler(GetOrderStatsQuery)
export class GetOrderStatsHandler implements IQueryHandler<GetOrderStatsQuery> {
  constructor(@Inject(ORDER_READER) private readonly orders: IOrderReader) {}

  execute(): Promise<IOrderStats> {
    return this.orders.stats();
  }
}
