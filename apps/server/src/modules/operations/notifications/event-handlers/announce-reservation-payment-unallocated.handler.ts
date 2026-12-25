import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { reservationPaymentUnallocatedEvent } from '#events/reservations.events.js';
import { Announcer } from '../services/announcer.js';
import { holdUnallocatedAlert } from '../messages/hold-messages.js';

type Payload = z.infer<typeof reservationPaymentUnallocatedEvent.schema>;

@DomainEventHandler(reservationPaymentUnallocatedEvent)
export class AnnounceReservationPaymentUnallocatedHandler implements IEventHandler<Payload> {
  constructor(private readonly announcer: Announcer) {}

  async handle({ id, payload }: IDomainEvent<Payload>): Promise<void> {
    await this.announcer.announce(id, 'reservationPaymentUnallocated', () =>
      Promise.resolve({ alert: holdUnallocatedAlert(payload) }),
    );
  }
}
