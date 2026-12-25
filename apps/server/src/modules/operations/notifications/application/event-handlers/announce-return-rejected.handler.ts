import { ConfigService } from '@nestjs/config';
import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { returnRejectedEvent } from '#events/returns.events.js';
import type { Env } from '#platform/config/env.schema.js';
import { Announcer } from '../services/announcer.js';
import { returnRejectedNotice } from '../messages/return-messages.js';

type Payload = z.infer<typeof returnRejectedEvent.schema>;

@DomainEventHandler(returnRejectedEvent)
export class AnnounceReturnRejectedHandler implements IEventHandler<Payload> {
  constructor(
    private readonly announcer: Announcer,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async handle({ id, payload }: IDomainEvent<Payload>): Promise<void> {
    const shopUrl = this.config.get('SHOP_PUBLIC_URL', { infer: true });
    await this.announcer.announce(id, 'returnRejected', () =>
      Promise.resolve({ customer: returnRejectedNotice(payload, shopUrl) }),
    );
  }
}
