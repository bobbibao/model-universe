import type { INewDomainEvent } from '../../src/common/application/domain-event.interface.js';
import type { IEventPublisher } from '../../src/common/application/event-publisher.interface.js';
import type { ITransaction } from '../../src/common/application/unit-of-work.interface.js';

/** Shows only events whose transaction committed, as the outbox would deliver them. */
export class RecordingEventPublisher implements IEventPublisher {
  readonly committed: INewDomainEvent[] = [];

  publish(events: readonly INewDomainEvent[], { transaction }: { readonly transaction: ITransaction }): Promise<void> {
    transaction.afterCommit(() => {
      this.committed.push(...events);
    });
    return Promise.resolve();
  }
}
