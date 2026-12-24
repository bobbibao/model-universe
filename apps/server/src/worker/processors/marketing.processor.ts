import { Processor } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { MarketingFacade } from '../../modules/growth/marketing/index.js';
import { WatchedWorkerHost } from '../watched-worker.host.js';
import { QUEUES } from '#platform/queue/queues.js';

/** The jobs that follow the ad platforms and Facebook, under the names in `SCHEDULES`. */
@Processor('marketing', QUEUES.marketing)
export class MarketingProcessor extends WatchedWorkerHost {
  constructor(private readonly marketing: MarketingFacade) {
    super();
  }

  async process({ name }: Pick<Job, 'name'>): Promise<void> {
    if (name === 'follow-up-marketing') await this.marketing.followUp();
    else if (name === 'sync-marketing-metrics') await this.marketing.syncMetrics();
    else throw new Error(`Unknown marketing job ${name}.`);
  }
}
