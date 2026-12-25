import { Inject } from '@nestjs/common';
import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { refundNeedsAttentionEvent } from '#events/refunds.events.js';
import { RefundsFacade } from '../../../../sales/refunds/index.js';
import { type INotificationOptions, NOTIFICATION_OPTIONS } from '../ports/notification-options.interface.js';
import { Announcer } from '../services/announcer.js';
import { findRefundFacts } from '../services/refund-facts.js';
import { refundNotice, refundProblemAlert } from '../messages/refund-messages.js';

type Payload = z.infer<typeof refundNeedsAttentionEvent.schema>;

@DomainEventHandler(refundNeedsAttentionEvent)
export class AnnounceRefundNeedsAttentionHandler implements IEventHandler<Payload> {
  constructor(
    private readonly announcer: Announcer,
    private readonly refunds: RefundsFacade,
    @Inject(NOTIFICATION_OPTIONS) private readonly options: INotificationOptions,
  ) {}

  async handle({ id, payload }: IDomainEvent<Payload>): Promise<void> {
    await this.announcer.announce(id, 'refundNeedsAttention', async () => {
      const facts = await findRefundFacts(this.refunds, payload);
      const { shopUrl } = this.options;
      return {
        // The shop still owes this money; the other problems are for staff alone.
        customer: payload.problem === 'payout_failed' ? refundNotice(facts, 'payout_failed', shopUrl) : null,
        alert: refundProblemAlert(facts, payload, id),
      };
    });
  }
}
