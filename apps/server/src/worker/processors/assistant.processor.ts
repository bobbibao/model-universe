import { Processor } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { AgentGatewayFacade } from '../../modules/operations/agent-gateway/index.js';
import { WatchedWorkerHost } from '../watched-worker.host.js';
import { QUEUES } from '#platform/queue/queues.js';

/** What the customer assistant remembers and learns, under the names in `SCHEDULES`. Its models are slow, so it has its own queue. */
@Processor('assistant', QUEUES.assistant)
export class AssistantProcessor extends WatchedWorkerHost {
  constructor(private readonly gateway: AgentGatewayFacade) {
    super();
  }

  async process({ name }: Pick<Job, 'name'>): Promise<void> {
    if (name === 'learn-from-customers') await this.gateway.learnFromCustomers();
    else if (name === 'prune-customer-memory') await this.gateway.pruneCustomerMemory();
    else if (name === 'tell-assistant-outcomes') await this.gateway.tellOutcomes();
    else if (name === 'teach-assistant') await this.gateway.teachAssistant();
    else throw new Error(`Unknown assistant job ${name}.`);
  }
}
