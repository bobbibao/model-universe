import { Inject } from '@nestjs/common';
import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { orderCancellationRejectedEvent } from '#events/orders.events.js';
import { OrdersFacade } from '../../../../sales/orders/index.js';
import { type INotificationOptions, NOTIFICATION_OPTIONS } from '../ports/notification-options.interface.js';
import { Announcer } from '../services/announcer.js';
import { cancelRejectedNotice } from '../messages/order-messages.js';

type Payload = z.infer<typeof orderCancellationRejectedEvent.schema>;

@DomainEventHandler(orderCancellationRejectedEvent)
export class AnnounceOrderCancellationRejectedHandler implements IEventHandler<Payload> {
  constructor(
    private readonly announcer: Announcer,
    private readonly orders: OrdersFacade,
    @Inject(NOTIFICATION_OPTIONS) private readonly options: INotificationOptions,
  ) {}

  async handle({ id, payload: { orderId, note } }: IDomainEvent<Payload>): Promise<void> {
    await this.announcer.announce(id, 'orderCancellationRejected', async () => {
      const order = await this.orders.find(orderId);
      const { shopUrl } = this.options;
      return order ? { customer: cancelRejectedNotice(order, note, shopUrl) } : {};
    });
  }
}
