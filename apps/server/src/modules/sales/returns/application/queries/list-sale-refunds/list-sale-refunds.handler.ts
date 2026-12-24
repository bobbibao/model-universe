import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { NotFoundError } from '#common/domain/errors.js';
import { OrdersFacade } from '../../../../orders/index.js';
import { refundLeft } from '../../../domain/sale-refund.policy.js';
import { type ISaleRefundRepository, SALE_REFUND_REPOSITORY } from '../../ports/sale-refund.repository.interface.js';
import { type ISaleRefundsView, ListSaleRefundsQuery } from './list-sale-refunds.query.js';

@QueryHandler(ListSaleRefundsQuery)
export class ListSaleRefundsHandler implements IQueryHandler<ListSaleRefundsQuery> {
  constructor(
    @Inject(SALE_REFUND_REPOSITORY) private readonly refunds: ISaleRefundRepository,
    private readonly orders: OrdersFacade,
  ) {}

  async execute({ orderId }: ListSaleRefundsQuery): Promise<ISaleRefundsView> {
    const order = await this.orders.find(orderId);
    if (!order) throw new NotFoundError('The order was not found.');
    const refunds = await this.refunds.listOfOrder(orderId);
    return { refunds, left: refundLeft(order, refunds) };
  }
}
