import { Inject } from '@nestjs/common';
import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { paymentConfirmedEvent } from '#events/payments.events.js';
import { OrdersFacade } from '../../../../sales/orders/index.js';
import { type INotificationOptions, NOTIFICATION_OPTIONS } from '../ports/notification-options.interface.js';
import { Announcer } from '../services/announcer.js';
import { depositAlert, depositNotice } from '../messages/payment-messages.js';

type Payload = z.infer<typeof paymentConfirmedEvent.schema>;

@DomainEventHandler(paymentConfirmedEvent)
export class AnnouncePaymentConfirmedHandler implements IEventHandler<Payload> {
  constructor(
    private readonly announcer: Announcer,
    private readonly orders: OrdersFacade,
    @Inject(NOTIFICATION_OPTIONS) private readonly options: INotificationOptions,
  ) {}

  async handle({ id, payload }: IDomainEvent<Payload>): Promise<void> {
    const { orderId, kind, isAtPlacement = false } = payload;
    // A top-up and the cash of the courier change nothing for the customer.
    if (kind !== 'receipt' || isAtPlacement) return;
    await this.announcer.announce(id, 'paymentConfirmed', async () => {
      const [order, delivery] = await Promise.all([this.orders.find(orderId), this.orders.findDelivery(orderId)]);
      if (!order?.fulfillmentMethod || !delivery) return {};
      const { shopUrl } = this.options;
      return { customer: depositNotice(order, delivery, shopUrl), alert: depositAlert(order, delivery) };
    });
  }
}
