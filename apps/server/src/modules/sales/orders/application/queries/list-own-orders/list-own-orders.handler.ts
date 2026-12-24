import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import type { IPage } from '#common/application/page.interface.js';
import { type IOrderReader, ORDER_READER } from '../../ports/order.reader.interface.js';
import { ReturnRegistry } from '../../services/return.registry.js';
import { OwnOrderPresenter } from '../../services/own-order.presenter.js';
import type { IOwnOrderView } from '../order.view.js';
import { ListOwnOrdersQuery } from './list-own-orders.query.js';

@QueryHandler(ListOwnOrdersQuery)
export class ListOwnOrdersHandler implements IQueryHandler<ListOwnOrdersQuery> {
  constructor(
    @Inject(ORDER_READER) private readonly orders: IOrderReader,
    private readonly presenter: OwnOrderPresenter,
    private readonly returns: ReturnRegistry,
  ) {}

  async execute({ customerUserId, tab, page }: ListOwnOrdersQuery): Promise<IPage<IOwnOrderView>> {
    const returned = tab === 'returns' ? await this.returns.listOrdersOf(customerUserId) : [];
    const returnedOrderIds = returned.map(({ orderId }) => orderId);
    const found = await this.orders.listOfCustomer(customerUserId, tab, page, returnedOrderIds);
    return { ...found, items: await this.presenter.present(found.items) };
  }
}
