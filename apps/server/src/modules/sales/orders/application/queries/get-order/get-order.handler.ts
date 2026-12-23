import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { NotFoundError } from '#common/domain/errors.js';
import { type IOrderReader, ORDER_READER } from '../../ports/order.reader.interface.js';
import { type IAdminOrderView, toAdminOrderView } from '../order.view.js';
import { GetOrderQuery } from './get-order.query.js';

@QueryHandler(GetOrderQuery)
export class GetOrderHandler implements IQueryHandler<GetOrderQuery> {
  constructor(@Inject(ORDER_READER) private readonly orders: IOrderReader) {}

  async execute({ orderId }: GetOrderQuery): Promise<IAdminOrderView> {
    const read = await this.orders.read(orderId);
    if (!read) throw new NotFoundError('The requested record was not found.');
    return toAdminOrderView(read);
  }
}
