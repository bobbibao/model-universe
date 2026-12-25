import { ConfigService } from '@nestjs/config';
import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { guaranteeTransferRecordedEvent } from '#events/marketplace.events.js';
import type { Env } from '#platform/config/env.schema.js';
import { Announcer } from '../services/announcer.js';
import { guaranteeTransferNotice } from '../messages/partner-messages.js';

type Payload = z.infer<typeof guaranteeTransferRecordedEvent.schema>;

@DomainEventHandler(guaranteeTransferRecordedEvent)
export class AnnounceGuaranteeTransferHandler implements IEventHandler<Payload> {
  constructor(
    private readonly announcer: Announcer,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async handle({ id, payload }: IDomainEvent<Payload>): Promise<void> {
    const shopUrl = this.config.get('SHOP_PUBLIC_URL', { infer: true });
    await this.announcer.announce(id, 'guaranteeTransfer', () =>
      Promise.resolve({ customer: guaranteeTransferNotice(payload, shopUrl) }),
    );
  }
}
