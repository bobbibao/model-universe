import { Inject } from '@nestjs/common';
import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { orderPlacedEvent } from '#events/orders.events.js';
import { OrdersFacade } from '../../../../orders/index.js';
import { PackagePlans } from '../services/package.plans.js';

type OrderPlacedPayload = z.infer<typeof orderPlacedEvent.schema>;

/** Staff see how to pack an order as soon as it exists. A second delivery of the event finds the plan and stops. */
@DomainEventHandler(orderPlacedEvent)
export class PlanPackagesOnOrderPlacedHandler implements IEventHandler<OrderPlacedPayload> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    private readonly orders: OrdersFacade,
    private readonly plans: PackagePlans,
  ) {}

  handle({ payload: { orderId } }: IDomainEvent<OrderPlacedPayload>): Promise<void> {
    return this.unitOfWork.run(async (transaction) => {
      const order = (await this.orders.lock([orderId], transaction)).get(orderId);
      if (order?.fulfillmentMethod === 'COURIER_COD') await this.plans.current(order, transaction);
    });
  }
}
