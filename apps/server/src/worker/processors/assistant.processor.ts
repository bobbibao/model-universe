import { Processor } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { AgentGatewayFacade } from '../../modules/operations/agent-gateway/index.js';
import { WatchedWorkerHost } from '../watched-worker.host.js';
import { QUEUES } from '#platform/queue/queues.js';

/** The memory of the customer assistant, under the names in `SCHEDULES`. Its models are slow, so it has its own queue. */
@Processor('assistant', QUEUES.assistant)
export class AssistantProcessor extends WatchedWorkerHost {
  constructor(private readonly gateway: AgentGatewayFacade) {
    super();
  }

  async process({ name }: Pick<Job, 'name'>): Promise<void> {
    if (name === 'learn-from-customers') await this.gateway.learnFromCustomers();
    else if (name === 'prune-customer-memory') await this.gateway.pruneCustomerMemory();
    else throw new Error(`Unknown assistant job ${name}.`);
  }
}
