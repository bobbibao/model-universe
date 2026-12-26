import { Processor } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { EngagementFacade } from '../../modules/customers/engagement/index.js';
import { WatchedWorkerHost } from '../watched-worker.host.js';
import { QUEUES } from '#platform/queue/queues.js';
import { ReconciliationFacade } from '../../modules/operations/reconciliation/index.js';

/** Follows the catalog for customers and staff, under the names in `SCHEDULES`. */
@Processor('catalog', QUEUES.catalog)
export class CatalogProcessor extends WatchedWorkerHost {
  constructor(
    private readonly engagement: EngagementFacade,
    private readonly reconciliation: ReconciliationFacade,
  ) {
    super();
  }

  async process({ name }: Pick<Job, 'name'>): Promise<void> {
    if (name === 'announce-restocks') await this.engagement.announceRestocks();
    else if (name === 'check-products') await this.reconciliation.checkProducts();
    else throw new Error(`Unknown catalog job ${name}.`);
  }
}
