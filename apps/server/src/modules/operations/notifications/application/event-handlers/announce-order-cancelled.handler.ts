import { Inject } from '@nestjs/common';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { orderCancelledEvent, type OrderCancelledPayload } from '#events/orders.events.js';
import { OrdersFacade } from '../../../../sales/orders/index.js';
import { RefundsFacade } from '../../../../sales/refunds/index.js';
import { type INotificationOptions, NOTIFICATION_OPTIONS } from '../ports/notification-options.interface.js';
import { Announcer } from '../services/announcer.js';
import { orderCancelledNotice, refundDueAlert } from '../messages/order-messages.js';

@DomainEventHandler(orderCancelledEvent)
export class AnnounceOrderCancelledHandler implements IEventHandler<OrderCancelledPayload> {
  constructor(
    private readonly announcer: Announcer,
    private readonly orders: OrdersFacade,
    private readonly refunds: RefundsFacade,
    @Inject(NOTIFICATION_OPTIONS) private readonly options: INotificationOptions,
  ) {}

  async handle({ id, payload: { orderId, cancelledBy } }: IDomainEvent<OrderCancelledPayload>): Promise<void> {
    await this.announcer.announce(id, 'orderCancelled', async () => {
      const order = await this.orders.find(orderId);
      if (!order) return {};
      const isToSource = order.prepaidVnd > 0 && (await this.isToSource(orderId));
      const { shopUrl } = this.options;
      return {
        // Customers who cancelled an unpaid order themselves know it.
        customer: cancelledBy === 'customer' ? null : orderCancelledNotice(order, isToSource, shopUrl),
        alert: refundDueAlert(order, isToSource),
      };
    });
  }

  /** The refund may be there already: the minute job adds it as soon as the order is cancelled. */
  private async isToSource(orderId: number): Promise<boolean> {
    return (await this.refunds.listOfOrders([orderId])).length > 0 || (await this.refunds.canRefundToSource(orderId));
  }
}
