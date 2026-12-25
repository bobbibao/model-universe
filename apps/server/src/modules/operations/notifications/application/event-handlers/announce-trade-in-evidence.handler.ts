import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { tradeInEvidenceAddedEvent } from '#events/trade-in.events.js';
import { Announcer } from '../services/announcer.js';
import { evidenceAddedAlert } from '../messages/trade-in-messages.js';

type Payload = z.infer<typeof tradeInEvidenceAddedEvent.schema>;

@DomainEventHandler(tradeInEvidenceAddedEvent)
export class AnnounceTradeInEvidenceHandler implements IEventHandler<Payload> {
  constructor(private readonly announcer: Announcer) {}

  async handle({ id, payload }: IDomainEvent<Payload>): Promise<void> {
    await this.announcer.announce(id, 'tradeInEvidence', () => Promise.resolve({ alert: evidenceAddedAlert(payload) }));
  }
}
