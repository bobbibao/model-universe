import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { NotFoundError } from '#common/domain/errors.js';
import { PaymentsFacade } from '../../../../payments/index.js';
import { type IOrderReader, ORDER_READER } from '../../ports/order.reader.interface.js';
import { type IAdminOrderDetailView, toAdminOrderView, without } from '../order.view.js';
import { GetOrderQuery } from './get-order.query.js';

@QueryHandler(GetOrderQuery)
export class GetOrderHandler implements IQueryHandler<GetOrderQuery> {
  constructor(
    @Inject(ORDER_READER) private readonly orders: IOrderReader,
    private readonly payments: PaymentsFacade,
  ) {}

  async execute({ orderId }: GetOrderQuery): Promise<IAdminOrderDetailView> {
    const [read, transfers] = await Promise.all([this.orders.read(orderId), this.payments.listTransfers([orderId])]);
    if (!read) throw new NotFoundError('The requested record was not found.');
    return { ...toAdminOrderView(read), transfers: transfers.map((transfer) => without(transfer, 'orderId')) };
  }
}
