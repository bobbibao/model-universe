import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { PaymentsFacade } from '../../modules/sales/payments/index.js';
import { QUEUES } from '#platform/queue/queues.js';

/** The minute jobs of payments, under the names in `SCHEDULES`. */
@Processor('payments', QUEUES.payments)
export class PaymentsProcessor extends WorkerHost {
  constructor(private readonly payments: PaymentsFacade) {
    super();
  }

  async process({ name }: Pick<Job, 'name'>): Promise<void> {
    // Asks payOS about open links: a webhook can be lost or late.
    if (name === 'reconcile-open-links') await this.payments.reconcileAllOpenLinks();
    else if (name === 'process-refunds') await this.payments.processRefunds();
    else throw new Error(`Unknown payments job ${name}.`);
  }
}
