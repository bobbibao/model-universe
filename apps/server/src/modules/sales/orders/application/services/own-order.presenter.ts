import { Injectable } from '@nestjs/common';
import { type IOrderTransfer, PaymentsFacade } from '../../../payments/index.js';
import { type ICustomerRefund, RefundsFacade } from '../../../refunds/index.js';
import type { IReadOrder } from '../ports/order.reader.interface.js';
import { type IOwnOrderView, toCustomerOrderView, without } from '../queries/order.view.js';

interface IOrderMoney {
  readonly transfers: readonly IOrderTransfer[];
  readonly refunds: readonly ICustomerRefund[];
}

/** Adds to orders what their customer paid and gets back. */
@Injectable()
export class OwnOrderPresenter {
  constructor(
    private readonly payments: PaymentsFacade,
    private readonly refunds: RefundsFacade,
  ) {}

  async present(orders: readonly IReadOrder[]): Promise<IOwnOrderView[]> {
    const money = await this.moneyOf(orders);
    return Promise.all(orders.map((read) => this.presentOne(read, money)));
  }

  /** Asked once for all orders of a list. */
  async moneyOf(orders: readonly IReadOrder[]): Promise<IOrderMoney> {
    const all = orders.map(({ order }) => order.props);
    const cancelled = all.filter(({ status }) => status === 'CANCELLED');
    const [transfers, refunds] = await Promise.all([
      this.payments.listTransfers(all.map(({ id }) => id)),
      this.refunds.listOfOrders(cancelled.map(({ id }) => id)),
    ]);
    return { transfers, refunds };
  }

  async presentOne(read: IReadOrder, money: IOrderMoney): Promise<IOwnOrderView> {
    const { id, status, prepaidVnd } = read.order.props;
    const hasMoneyLeft = status === 'CANCELLED' && prepaidVnd > 0;
    const refunds = money.refunds.filter(({ entityId }) => entityId === id);
    return {
      ...toCustomerOrderView(read),
      outstandingVnd: read.order.outstandingVnd,
      refundableVnd: hasMoneyLeft ? await this.refunds.refundableVnd('purchase_refund', id) : 0,
      transfers: money.transfers
        .filter(({ orderId }) => orderId === id)
        .map((transfer) => ({
          id: transfer.id,
          kind: transfer.kind,
          amountVnd: transfer.amountVnd,
          createdAt: transfer.createdAt,
        })),
      refunds: refunds.map((refund) => without(refund, 'entityId')),
      isRefundedToSource: await this.isRefundedToSource(read, refunds),
    };
  }

  private async isRefundedToSource({ order }: IReadOrder, refunds: readonly ICustomerRefund[]): Promise<boolean> {
    const { id, status, prepaidVnd, cancellationFeeVnd } = order.props;
    const isOwed = status === 'CANCELLED' && prepaidVnd > 0 && cancellationFeeVnd === 0 && refunds.length === 0;
    return isOwed && (await this.refunds.canRefundToSource(id));
  }
}
