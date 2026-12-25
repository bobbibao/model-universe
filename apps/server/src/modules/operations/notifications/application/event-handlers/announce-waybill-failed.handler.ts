import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { waybillFailedEvent } from '#events/shipping.events.js';
import { Announcer } from '../services/announcer.js';
import { waybillFailedAlert } from '../messages/shipment-messages.js';

type Payload = z.infer<typeof waybillFailedEvent.schema>;

@DomainEventHandler(waybillFailedEvent)
export class AnnounceWaybillFailedHandler implements IEventHandler<Payload> {
  constructor(private readonly announcer: Announcer) {}

  async handle({ id, payload }: IDomainEvent<Payload>): Promise<void> {
    const alert = waybillFailedAlert(payload);
    await this.announcer.announce(id, 'waybillFailed', () => Promise.resolve({ alert }));
  }
}
