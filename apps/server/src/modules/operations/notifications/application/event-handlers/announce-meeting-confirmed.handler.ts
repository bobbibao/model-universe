import { ConfigService } from '@nestjs/config';
import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { meetingConfirmedEvent } from '#events/shipping.events.js';
import type { Env } from '#platform/config/env.schema.js';
import { OrdersFacade } from '../../../../sales/orders/index.js';
import { Announcer } from '../services/announcer.js';
import { meetingConfirmedNotice } from '../messages/meeting-messages.js';

type Payload = z.infer<typeof meetingConfirmedEvent.schema>;

@DomainEventHandler(meetingConfirmedEvent)
export class AnnounceMeetingConfirmedHandler implements IEventHandler<Payload> {
  constructor(
    private readonly announcer: Announcer,
    private readonly orders: OrdersFacade,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async handle({ id, payload }: IDomainEvent<Payload>): Promise<void> {
    await this.announcer.announce(id, 'meetingConfirmed', async () => {
      const order = await this.orders.find(payload.orderId);
      const shopUrl = this.config.get('SHOP_PUBLIC_URL', { infer: true });
      return order ? { customer: meetingConfirmedNotice(order, payload, shopUrl) } : {};
    });
  }
}
