import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import type { IPage } from '#common/application/page.interface.js';
import { type IOrderReader, ORDER_READER } from '../../ports/order.reader.interface.js';
import { type IAdminOrderRowView, toAdminOrderView } from '../order.view.js';
import { ListOrdersQuery } from './list-orders.query.js';
import { IdentityFacade } from '../../../../../customers/identity/index.js';

@QueryHandler(ListOrdersQuery)
export class ListOrdersHandler implements IQueryHandler<ListOrdersQuery> {
  constructor(
    @Inject(ORDER_READER) private readonly orders: IOrderReader,
    private readonly identity: IdentityFacade,
  ) {}

  async execute({ search }: ListOrdersQuery): Promise<IPage<IAdminOrderRowView>> {
    const found = await this.orders.search(search);
    const userIds = found.items.flatMap(({ order }) => order.props.customerUserId ?? []);
    const customers = new Map((await this.identity.listNames(userIds)).map((customer) => [customer.id, customer]));
    return {
      ...found,
      items: found.items.map((read) => {
        const { customerUserId } = read.order.props;
        return {
          ...toAdminOrderView(read),
          outstandingVnd: read.order.outstandingVnd,
          customer: customerUserId === null ? null : (customers.get(customerUserId) ?? null),
        };
      }),
    };
  }
}
