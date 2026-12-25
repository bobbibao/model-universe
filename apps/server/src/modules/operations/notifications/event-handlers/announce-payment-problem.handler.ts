import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { paymentProblemDetectedEvent } from '#events/payments.events.js';
import { Announcer } from '../services/announcer.js';
import { paymentProblemAlert } from '../messages/payment-messages.js';

type Payload = z.infer<typeof paymentProblemDetectedEvent.schema>;

@DomainEventHandler(paymentProblemDetectedEvent)
export class AnnouncePaymentProblemHandler implements IEventHandler<Payload> {
  constructor(private readonly announcer: Announcer) {}

  async handle({ id, payload }: IDomainEvent<Payload>): Promise<void> {
    const alert = paymentProblemAlert(payload);
    await this.announcer.announce(id, 'paymentProblem', () => Promise.resolve({ alert }));
  }
}
