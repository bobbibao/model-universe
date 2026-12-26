import { Inject } from '@nestjs/common';
import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { orderShippedEvent } from '#events/orders.events.js';
import { OrdersFacade } from '../../../../../sales/orders/index.js';
import { type INotificationOptions, NOTIFICATION_OPTIONS } from '../ports/notification-options.interface.js';
import { Announcer } from '../services/announcer.js';
import { orderShippedNotice } from '../orders/order-messages.js';

type Payload = z.infer<typeof orderShippedEvent.schema>;

@DomainEventHandler(orderShippedEvent)
export class AnnounceOrderShippedHandler implements IEventHandler<Payload> {
  constructor(
    private readonly announcer: Announcer,
    private readonly orders: OrdersFacade,
    @Inject(NOTIFICATION_OPTIONS) private readonly options: INotificationOptions,
  ) {}

  async handle({ id, payload }: IDomainEvent<Payload>): Promise<void> {
    await this.announcer.announce(id, 'orderShipped', async () => {
      const order = await this.orders.find(payload.orderId);
      // An order with a delivery method hears it from its parcels or at the handover.
      if (!order || order.fulfillmentMethod) return {};
      const { shopUrl } = this.options;
      return { customer: orderShippedNotice(order, shopUrl) };
    });
  }
}
