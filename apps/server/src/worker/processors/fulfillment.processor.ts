import { Processor, WorkerHost } from '@nestjs/bullmq';
import { OrdersFacade } from '../../modules/sales/orders/index.js';
import { QUEUES } from '#platform/queue/queues.js';

/** The minute job of orders: cancels what nobody paid or answered in time. */
@Processor('fulfillment', QUEUES.fulfillment)
export class FulfillmentProcessor extends WorkerHost {
  constructor(private readonly orders: OrdersFacade) {
    super();
  }

  process(): Promise<void> {
    return this.orders.cancelOverdue();
  }
}
