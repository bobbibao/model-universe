import { Processor } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { WatchedWorkerHost } from '../watched-worker.host.js';
import { QUEUES } from '#platform/queue/queues.js';
import { CheckoutFacade } from '../../modules/sales/checkout/index.js';
import { OrdersFacade } from '../../modules/sales/orders/index.js';
import { ReservationsFacade } from '../../modules/sales/reservations/index.js';
import { ShippingFacade } from '../../modules/sales/shipping/index.js';

/** The minute jobs of checkouts, orders, holds and parcels, under the names in `SCHEDULES`: end what nobody paid or answered in time. */
@Processor('fulfillment', QUEUES.fulfillment)
export class FulfillmentProcessor extends WatchedWorkerHost {
  constructor(
    private readonly checkout: CheckoutFacade,
    private readonly orders: OrdersFacade,
    private readonly shipping: ShippingFacade,
    private readonly reservations: ReservationsFacade,
  ) {
    super();
  }

  async process({ name }: Pick<Job, 'name'>): Promise<void> {
    if (name === 'expire-checkouts') await this.checkout.expireOverdue();
    else if (name === 'cancel-overdue-orders') await this.orders.cancelOverdue();
    else if (name === 'book-waybills') await this.shipping.bookReadyOrders();
    else if (name === 'sync-shipments') await this.shipping.syncShipments();
    else if (name === 'follow-holds') await this.reservations.followDeadlines();
    else throw new Error(`Unknown fulfillment job ${name}.`);
  }
}
