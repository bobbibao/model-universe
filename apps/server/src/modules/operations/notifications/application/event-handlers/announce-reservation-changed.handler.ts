import { Inject } from '@nestjs/common';
import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { reservationChangedEvent } from '#events/reservations.events.js';
import { type INotificationOptions, NOTIFICATION_OPTIONS } from '../ports/notification-options.interface.js';
import { Announcer } from '../services/announcer.js';
import { holdChangedNotice } from '../messages/hold-messages.js';

type Payload = z.infer<typeof reservationChangedEvent.schema>;

@DomainEventHandler(reservationChangedEvent)
export class AnnounceReservationChangedHandler implements IEventHandler<Payload> {
  constructor(
    private readonly announcer: Announcer,
    @Inject(NOTIFICATION_OPTIONS) private readonly options: INotificationOptions,
  ) {}

  async handle({ id, payload }: IDomainEvent<Payload>): Promise<void> {
    // The payment has a notice of its own.
    if (payload.action === 'payment_confirmed') return;
    const { shopUrl } = this.options;
    await this.announcer.announce(id, 'reservationChanged', () =>
      Promise.resolve({ customer: holdChangedNotice(payload, shopUrl) }),
    );
  }
}
