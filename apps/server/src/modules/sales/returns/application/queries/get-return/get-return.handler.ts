import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { OrdersFacade } from '../../../../orders/index.js';
import { paidForGoodsVnd, paidForUnits } from '../../../domain/return.policy.js';
import { type IReturnRepository, RETURN_REPOSITORY } from '../../ports/return.repository.interface.js';
import { returnNotFound } from '../../services/return.changer.js';
import { ReturnPresenter } from '../../services/return.presenter.js';
import type { IAdminReturnView } from '../return.view.js';
import { GetReturnQuery } from './get-return.query.js';

@QueryHandler(GetReturnQuery)
export class GetReturnHandler implements IQueryHandler<GetReturnQuery> {
  constructor(
    @Inject(RETURN_REPOSITORY) private readonly returns: IReturnRepository,
    private readonly orders: OrdersFacade,
    private readonly presenter: ReturnPresenter,
  ) {}

  async execute({ returnId }: GetReturnQuery): Promise<IAdminReturnView> {
    const request = await this.returns.find(returnId);
    const order = request && (await this.orders.find(request.props.orderId));
    if (!order) throw returnNotFound();
    const { customerUserId, lines } = request.props;
    const { totalVnd, deliveredAt, createdAt } = order;
    return {
      ...(await this.presenter.detail(request, order)),
      customer: (await this.presenter.customers([customerUserId])).get(customerUserId) ?? null,
      order: { totalVnd, deliveredAt, createdAt },
      refundLimits: {
        orderVnd: paidForGoodsVnd(order),
        lines: lines.map(({ id, orderItemId, quantity }) => ({
          lineId: id,
          maxVnd: paidForUnits(order, orderItemId, quantity),
        })),
      },
    };
  }
}
