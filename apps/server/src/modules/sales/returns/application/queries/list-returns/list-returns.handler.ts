import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import type { IPage } from '#common/application/page.interface.js';
import { OrdersFacade } from '../../../../orders/index.js';
import { type IReturnRepository, RETURN_REPOSITORY } from '../../ports/return.repository.interface.js';
import { ReturnPresenter } from '../../services/return.presenter.js';
import { type IAdminReturnRowView, toReturnView } from '../return.view.js';
import { ListReturnsQuery } from './list-returns.query.js';

@QueryHandler(ListReturnsQuery)
export class ListReturnsHandler implements IQueryHandler<ListReturnsQuery> {
  constructor(
    @Inject(RETURN_REPOSITORY) private readonly returns: IReturnRepository,
    private readonly orders: OrdersFacade,
    private readonly presenter: ReturnPresenter,
  ) {}

  async execute({ search }: ListReturnsQuery): Promise<IPage<IAdminReturnRowView>> {
    const { items, ...page } = await this.returns.search(search);
    const [sold, customers] = await Promise.all([
      this.orders.listLines([...new Set(items.map(({ props }) => props.orderId))]),
      this.presenter.customers(items.map(({ props }) => props.customerUserId)),
    ]);
    return {
      ...page,
      items: items.map((request) => {
        const { orderId, customerUserId } = request.props;
        const view = toReturnView(request, { lines: sold.get(orderId) ?? [] });
        return { ...view, customer: customers.get(customerUserId) ?? null };
      }),
    };
  }
}
