import { Injectable } from '@nestjs/common';
import { Outbox } from '@nestjs/outbox';
import { ClsService } from 'nestjs-cls';
import type { INewDomainEvent } from '../../common/application/events/domain-event.interface.js';
import type { IEventPublisher } from '../../common/application/events/event-publisher.interface.js';
import type { ITransaction } from '../../common/application/unit-of-work.interface.js';
import { eventDefinition } from './event-definitions.js';

@Injectable()
export class OutboxEventPublisher implements IEventPublisher {
  constructor(
    private readonly outbox: Outbox,
    private readonly cls: ClsService,
  ) {}

  /** Events are delivered at least once and in no promised order: handlers read the current state when it matters. */
  async publish(
    events: readonly INewDomainEvent[],
    { transaction }: { readonly transaction: ITransaction },
  ): Promise<void> {
    const headers = this.cls.isActive() ? { requestId: this.cls.getId() } : {};
    for (const { type, payload } of events) {
      await this.outbox.add(transaction, { topic: eventDefinition(type).type, payload, headers });
    }
  }
}
