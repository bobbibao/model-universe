import { ConfigService } from '@nestjs/config';
import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { returnReceivedEvent } from '#events/returns.events.js';
import type { Env } from '#platform/config/env.schema.js';
import { Announcer } from '../services/announcer.js';
import { returnReceivedNotice } from '../messages/return-messages.js';

type Payload = z.infer<typeof returnReceivedEvent.schema>;

@DomainEventHandler(returnReceivedEvent)
export class AnnounceReturnReceivedHandler implements IEventHandler<Payload> {
  constructor(
    private readonly announcer: Announcer,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async handle({ id, payload }: IDomainEvent<Payload>): Promise<void> {
    const shopUrl = this.config.get('SHOP_PUBLIC_URL', { infer: true });
    await this.announcer.announce(id, 'returnReceived', () =>
      Promise.resolve({ customer: returnReceivedNotice(payload, shopUrl) }),
    );
  }
}
