import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { listingSubmittedEvent } from '#events/marketplace.events.js';
import { Announcer } from '../services/announcer.js';
import { listingSubmittedAlert } from '../messages/partner-messages.js';

type Payload = z.infer<typeof listingSubmittedEvent.schema>;

@DomainEventHandler(listingSubmittedEvent)
export class AnnounceListingSubmittedHandler implements IEventHandler<Payload> {
  constructor(private readonly announcer: Announcer) {}

  async handle({ id, payload }: IDomainEvent<Payload>): Promise<void> {
    await this.announcer.announce(id, 'listingSubmitted', () =>
      Promise.resolve({ alert: listingSubmittedAlert(payload) }),
    );
  }
}
