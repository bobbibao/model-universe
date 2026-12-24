import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { OrdersFacade } from '../../../../orders/index.js';
import { type IReturnRepository, RETURN_REPOSITORY } from '../../ports/return.repository.interface.js';
import { returnNotFound } from '../../services/return.changer.js';
import { ReturnPresenter } from '../../services/return.presenter.js';
import type { IReturnDetailView } from '../return.view.js';
import { GetOwnReturnQuery } from './get-own-return.query.js';

@QueryHandler(GetOwnReturnQuery)
export class GetOwnReturnHandler implements IQueryHandler<GetOwnReturnQuery> {
  constructor(
    @Inject(RETURN_REPOSITORY) private readonly returns: IReturnRepository,
    private readonly orders: OrdersFacade,
    private readonly presenter: ReturnPresenter,
  ) {}

  async execute({ returnId, customerUserId }: GetOwnReturnQuery): Promise<IReturnDetailView> {
    const request = await this.returns.find(returnId);
    const order = request?.props.customerUserId === customerUserId && (await this.orders.find(request.props.orderId));
    if (!request || !order) throw returnNotFound();
    return this.presenter.detail(request, order);
  }
}
