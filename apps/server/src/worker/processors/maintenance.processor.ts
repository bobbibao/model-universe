import { Processor, WorkerHost } from '@nestjs/bullmq';
import { OutboxInbox } from '@nestjs/outbox';
import { PostgresIdempotencyStore } from '#platform/idempotency/postgres-idempotency.store.js';
import { IdentityFacade } from '../../modules/customers/identity/index.js';
import { LoyaltyFacade } from '../../modules/customers/loyalty/index.js';
import { QUEUES } from '#platform/queue/queues.js';

/** Longer than a failed event stays in its queue, so a replay from there is still recognised. */
const INBOX_RETENTION = '60d';

/** Deletes expired idempotency keys and sessions, and old inbox records; credits the points that are due. */
@Processor('maintenance', QUEUES.maintenance)
export class MaintenanceProcessor extends WorkerHost {
  constructor(
    private readonly idempotencyKeys: PostgresIdempotencyStore,
    private readonly inbox: OutboxInbox,
    private readonly identity: IdentityFacade,
    private readonly loyalty: LoyaltyFacade,
  ) {
    super();
  }

  async process(): Promise<void> {
    await this.idempotencyKeys.prune();
    await this.inbox.prune(INBOX_RETENTION);
    await this.identity.removeExpiredSessions();
    await this.loyalty.creditMaturedOrders();
  }
}
