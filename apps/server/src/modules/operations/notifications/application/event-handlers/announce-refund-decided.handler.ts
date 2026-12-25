import { ConfigService } from '@nestjs/config';
import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { refundDecidedEvent } from '#events/refunds.events.js';
import type { Env } from '#platform/config/env.schema.js';
import { RefundsFacade } from '../../../../sales/refunds/index.js';
import { Announcer } from '../services/announcer.js';
import { findRefundFacts } from '../services/refund-facts.js';
import { refundNotice } from '../messages/refund-messages.js';

type Payload = z.infer<typeof refundDecidedEvent.schema>;

@DomainEventHandler(refundDecidedEvent)
export class AnnounceRefundDecidedHandler implements IEventHandler<Payload> {
  constructor(
    private readonly announcer: Announcer,
    private readonly refunds: RefundsFacade,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async handle({ id, payload }: IDomainEvent<Payload>): Promise<void> {
    await this.announcer.announce(id, 'refundDecided', async () => {
      const facts = await findRefundFacts(this.refunds, payload);
      const shopUrl = this.config.get('SHOP_PUBLIC_URL', { infer: true });
      return { customer: refundNotice(facts, payload.isApproved ? 'approved' : 'rejected', shopUrl) };
    });
  }
}
