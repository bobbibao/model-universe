import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { returnRequestedEvent } from '#events/returns.events.js';
import { Announcer } from '../services/announcer.js';
import { returnRequestedAlert } from '../messages/return-messages.js';

type Payload = z.infer<typeof returnRequestedEvent.schema>;

@DomainEventHandler(returnRequestedEvent)
export class AnnounceReturnRequestedHandler implements IEventHandler<Payload> {
  constructor(private readonly announcer: Announcer) {}

  async handle({ id, payload }: IDomainEvent<Payload>): Promise<void> {
    await this.announcer.announce(id, 'returnRequested', () =>
      Promise.resolve({ alert: returnRequestedAlert(payload) }),
    );
  }
}
