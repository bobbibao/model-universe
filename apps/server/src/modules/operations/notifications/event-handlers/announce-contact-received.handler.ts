import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { contactReceivedEvent } from '#events/engagement.events.js';
import { Announcer } from '../services/announcer.js';
import { contactReceivedAlert } from '../messages/engagement-messages.js';

type Payload = z.infer<typeof contactReceivedEvent.schema>;

@DomainEventHandler(contactReceivedEvent)
export class AnnounceContactReceivedHandler implements IEventHandler<Payload> {
  constructor(private readonly announcer: Announcer) {}

  async handle({ id, payload }: IDomainEvent<Payload>): Promise<void> {
    await this.announcer.announce(id, 'contactReceived', () =>
      Promise.resolve({ alert: contactReceivedAlert(payload) }),
    );
  }
}
