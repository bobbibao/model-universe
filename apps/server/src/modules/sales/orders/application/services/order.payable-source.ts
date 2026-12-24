import { Inject, Injectable } from '@nestjs/common';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { orderCompletedEvent } from '#events/orders.events.js';
import type { IAppliedReceipt, IPayableSnapshot, IPayableSource } from '../../../payments/index.js';
import { type IOrderRepository, ORDER_REPOSITORY } from '../ports/order.repository.interface.js';
import { type IShopRecords, SHOP_RECORDS } from '../ports/shop-records.interface.js';
import { type IWaybills, WAYBILLS } from '../ports/waybills.interface.js';

/** Lets `payments` take the money of an order. */
@Injectable()
export class OrderPayableSource implements IPayableSource {
  readonly type = 'order';

  constructor(
    @Inject(ORDER_REPOSITORY) private readonly orders: IOrderRepository,
    @Inject(SHOP_RECORDS) private readonly records: IShopRecords,
    @Inject(WAYBILLS) private readonly waybills: IWaybills,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
  ) {}

  async find(id: number, transaction?: ITransaction): Promise<IPayableSnapshot | null> {
    const [order] = transaction ? await this.orders.lock([id], transaction) : [await this.orders.find(id)];
    if (!order) return null;
    const { customerUserId, totalVnd, prepaidVnd, upfrontDueVnd, cancellationFeeVnd } = order.props;
    return {
      ownerUserId: customerUserId,
      totalVnd,
      prepaidVnd,
      upfrontDueVnd,
      cancellationFeeVnd,
      isOpen: order.isPayable,
      isCancelled: order.props.status === 'CANCELLED',
      hasWaybill: (await this.waybills.stateOf(id, transaction)) !== 'none',
      awaitsCollection: order.awaitsCollection,
      paymentDueAt: order.paymentDeadline,
      buyer: {
        name: order.props.recipientName,
        phone: order.props.phone,
        email: customerUserId === null ? null : await this.records.findEmail(customerUserId, transaction),
      },
    };
  }

  listRefundable(cancelledSince: Date): Promise<number[]> {
    return this.orders.listRefundable(cancelledSince);
  }

  async applyReceipt(id: number, { kind, receivedVnd }: IAppliedReceipt, transaction: ITransaction): Promise<number> {
    const [order] = await this.orders.lock([id], transaction);
    if (!order) throw new NotFoundError('The requested record was not found.');
    if (kind === 'collection') order.confirmCollection();
    else order.receiveUpfront(receivedVnd);
    await this.orders.savePayment(order, transaction);
    if (order.isCompleted) {
      const { customerUserId } = order.props;
      await this.events.publish([orderCompletedEvent.of({ orderId: id, customerUserId })], { transaction });
    }
    return id;
  }
}
