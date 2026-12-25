import { Inject } from '@nestjs/common';
import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { refundRequestedEvent } from '#events/refunds.events.js';
import { RefundsFacade } from '../../../../sales/refunds/index.js';
import { type INotificationOptions, NOTIFICATION_OPTIONS } from '../ports/notification-options.interface.js';
import { Announcer } from '../services/announcer.js';
import { findRefundFacts } from '../services/refund-facts.js';
import { refundNotice, refundRequestedAlert } from '../messages/refund-messages.js';

type Payload = z.infer<typeof refundRequestedEvent.schema>;

@DomainEventHandler(refundRequestedEvent)
export class AnnounceRefundRequestedHandler implements IEventHandler<Payload> {
  constructor(
    private readonly announcer: Announcer,
    private readonly refunds: RefundsFacade,
    @Inject(NOTIFICATION_OPTIONS) private readonly options: INotificationOptions,
  ) {}

  async handle({ id, payload }: IDomainEvent<Payload>): Promise<void> {
    await this.announcer.announce(id, 'refundRequested', async () => {
      const facts = await findRefundFacts(this.refunds, payload);
      const { shopUrl } = this.options;
      return {
        customer: refundNotice(facts, 'requested', shopUrl),
        // Who names their account waits for staff.
        alert: payload.isByCustomer ? refundRequestedAlert(facts) : null,
      };
    });
  }
}
