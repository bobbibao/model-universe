import { ConfigService } from '@nestjs/config';
import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { orderPlacedEvent } from '#events/orders.events.js';
import type { Env } from '#platform/config/env.schema.js';
import { OrdersFacade } from '../../../../sales/orders/index.js';
import { Announcer } from '../services/announcer.js';
import { orderPlacedAlert, orderPlacedNotice } from '../messages/order-messages.js';

type Payload = z.infer<typeof orderPlacedEvent.schema>;

@DomainEventHandler(orderPlacedEvent)
export class AnnounceOrderPlacedHandler implements IEventHandler<Payload> {
  constructor(
    private readonly announcer: Announcer,
    private readonly orders: OrdersFacade,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async handle({ id, payload: { orderId } }: IDomainEvent<Payload>): Promise<void> {
    await this.announcer.announce(id, 'orderPlaced', async () => {
      const [order, delivery] = await Promise.all([this.orders.find(orderId), this.orders.findDelivery(orderId)]);
      if (!order || !delivery) return {};
      const shopUrl = this.config.get('SHOP_PUBLIC_URL', { infer: true });
      return { customer: orderPlacedNotice(order, delivery, shopUrl), alert: orderPlacedAlert(order) };
    });
  }
}
