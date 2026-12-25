import { Inject } from '@nestjs/common';
import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { orderPlacedEvent } from '#events/orders.events.js';
import { OrdersFacade } from '../../../../sales/orders/index.js';
import { type INotificationOptions, NOTIFICATION_OPTIONS } from '../ports/notification-options.interface.js';
import { Announcer } from '../services/announcer.js';
import { orderPlacedAlert, orderPlacedNotice } from '../messages/order-messages.js';

type Payload = z.infer<typeof orderPlacedEvent.schema>;

@DomainEventHandler(orderPlacedEvent)
export class AnnounceOrderPlacedHandler implements IEventHandler<Payload> {
  constructor(
    private readonly announcer: Announcer,
    private readonly orders: OrdersFacade,
    @Inject(NOTIFICATION_OPTIONS) private readonly options: INotificationOptions,
  ) {}

  async handle({ id, payload: { orderId } }: IDomainEvent<Payload>): Promise<void> {
    await this.announcer.announce(id, 'orderPlaced', async () => {
      const [order, delivery] = await Promise.all([this.orders.find(orderId), this.orders.findDelivery(orderId)]);
      if (!order || !delivery) return {};
      const { shopUrl } = this.options;
      return { customer: orderPlacedNotice(order, delivery, shopUrl), alert: orderPlacedAlert(order) };
    });
  }
}
