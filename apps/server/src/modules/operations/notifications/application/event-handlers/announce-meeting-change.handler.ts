import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { meetingChangeRequestedEvent } from '#events/shipping.events.js';
import { Announcer } from '../services/announcer.js';
import { meetingChangeAlert } from '../messages/meeting-messages.js';

type Payload = z.infer<typeof meetingChangeRequestedEvent.schema>;

@DomainEventHandler(meetingChangeRequestedEvent)
export class AnnounceMeetingChangeHandler implements IEventHandler<Payload> {
  constructor(private readonly announcer: Announcer) {}

  async handle({ id, payload }: IDomainEvent<Payload>): Promise<void> {
    const alert = meetingChangeAlert(payload, id);
    await this.announcer.announce(id, 'meetingChange', () => Promise.resolve({ alert }));
  }
}
