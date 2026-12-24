import { Processor } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { EngagementFacade } from '../../modules/customers/engagement/index.js';
import { WatchedWorkerHost } from '../watched-worker.host.js';
import { QUEUES } from '#platform/queue/queues.js';

/** Follows the catalog for customers, under the names in `SCHEDULES`. */
@Processor('catalog', QUEUES.catalog)
export class CatalogProcessor extends WatchedWorkerHost {
  constructor(private readonly engagement: EngagementFacade) {
    super();
  }

  async process({ name }: Pick<Job, 'name'>): Promise<void> {
    if (name === 'announce-restocks') await this.engagement.announceRestocks();
    else throw new Error(`Unknown catalog job ${name}.`);
  }
}
