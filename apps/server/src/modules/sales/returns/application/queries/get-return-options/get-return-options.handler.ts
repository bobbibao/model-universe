import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { NotFoundError } from '#common/domain/errors.js';
import { OrdersFacade } from '../../../../orders/index.js';
import { returnDeadline, returnRefusal } from '../../../domain/return.policy.js';
import { type IReturnRepository, RETURN_REPOSITORY } from '../../ports/return.repository.interface.js';
import { type IReturnOptionsView, toReturnView } from '../return.view.js';
import { GetReturnOptionsQuery } from './get-return-options.query.js';

@QueryHandler(GetReturnOptionsQuery)
export class GetReturnOptionsHandler implements IQueryHandler<GetReturnOptionsQuery> {
  constructor(
    @Inject(RETURN_REPOSITORY) private readonly returns: IReturnRepository,
    private readonly orders: OrdersFacade,
  ) {}

  async execute({ orderId, customerUserId }: GetReturnOptionsQuery): Promise<IReturnOptionsView> {
    const order = await this.orders.find(orderId);
    if (order?.customerUserId !== customerUserId) throw new NotFoundError('The order was not found.');
    const requested = await this.returns.requestedQuantities(orderId);
    return {
      refusal: returnRefusal(order, new Date()),
      deadline: returnDeadline(order),
      lines: order.lines.map(({ id, quantity }) => ({
        orderItemId: id,
        returnable: Math.max(0, quantity - (requested.get(id) ?? 0)),
      })),
      returns: (await this.returns.listOfOrder(orderId)).map((request) => toReturnView(request, order)),
    };
  }
}
