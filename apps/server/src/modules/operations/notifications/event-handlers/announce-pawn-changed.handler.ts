import { ConfigService } from '@nestjs/config';
import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { pawnChangedEvent } from '#events/trade-in.events.js';
import type { Env } from '#platform/config/env.schema.js';
import { Announcer } from '../services/announcer.js';
import { pawnChangedNotice } from '../messages/trade-in-messages.js';

type Payload = z.infer<typeof pawnChangedEvent.schema>;

@DomainEventHandler(pawnChangedEvent)
export class AnnouncePawnChangedHandler implements IEventHandler<Payload> {
  constructor(
    private readonly announcer: Announcer,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async handle({ id, payload }: IDomainEvent<Payload>): Promise<void> {
    // The decision about a condition has a notice of its own.
    if (payload.action.startsWith('condition_case_')) return;
    const shopUrl = this.config.get('SHOP_PUBLIC_URL', { infer: true });
    await this.announcer.announce(id, 'pawnChanged', () =>
      Promise.resolve({ customer: pawnChangedNotice(payload, id, shopUrl) }),
    );
  }
}
