import { Processor, WorkerHost } from '@nestjs/bullmq';
import { PaymentsFacade } from '../../modules/sales/payments/index.js';
import { QUEUES } from '../../platform/queue/queues.js';

/** Asks payOS about open links every minute: a webhook can be lost or late. */
@Processor('payments', QUEUES.payments)
export class PaymentsProcessor extends WorkerHost {
  constructor(private readonly payments: PaymentsFacade) {
    super();
  }

  async process(): Promise<void> {
    await this.payments.reconcileOpenLinks();
  }
}
