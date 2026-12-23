import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { NotFoundError } from '#common/domain/errors.js';
import { type IOrderReader, ORDER_READER } from '../../ports/order.reader.interface.js';
import { OwnOrderPresenter } from '../../services/own-order.presenter.js';
import type { IOwnOrderView } from '../order.view.js';
import { GetOwnOrderQuery } from './get-own-order.query.js';

@QueryHandler(GetOwnOrderQuery)
export class GetOwnOrderHandler implements IQueryHandler<GetOwnOrderQuery> {
  constructor(
    @Inject(ORDER_READER) private readonly orders: IOrderReader,
    private readonly presenter: OwnOrderPresenter,
  ) {}

  async execute({ orderId, customerUserId }: GetOwnOrderQuery): Promise<IOwnOrderView> {
    const read = await this.orders.read(orderId);
    if (read?.order.props.customerUserId !== customerUserId)
      throw new NotFoundError('The requested record was not found.');
    return this.presenter.presentOne(read, await this.presenter.moneyOf([read]));
  }
}
