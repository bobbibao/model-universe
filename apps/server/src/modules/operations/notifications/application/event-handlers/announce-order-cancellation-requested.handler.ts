import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { orderCancellationRequestedEvent } from '#events/orders.events.js';
import { OrdersFacade } from '../../../../sales/orders/index.js';
import { Announcer } from '../services/announcer.js';
import { cancelRequestedAlert } from '../messages/order-messages.js';

type Payload = z.infer<typeof orderCancellationRequestedEvent.schema>;

@DomainEventHandler(orderCancellationRequestedEvent)
export class AnnounceOrderCancellationRequestedHandler implements IEventHandler<Payload> {
  constructor(
    private readonly announcer: Announcer,
    private readonly orders: OrdersFacade,
  ) {}

  async handle({ id, payload: { orderId } }: IDomainEvent<Payload>): Promise<void> {
    await this.announcer.announce(id, 'orderCancellationRequested', async () => {
      const order = await this.orders.find(orderId);
      return order ? { alert: cancelRequestedAlert(order) } : {};
    });
  }
}
