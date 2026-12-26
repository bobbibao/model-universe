import { Inject, Injectable } from '@nestjs/common';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { orderCompletedEvent, orderDeliveredEvent, orderShippedEvent } from '#events/orders.events.js';
import type { Order } from '../../domain/order.entity.js';
import { type IOrderRepository, ORDER_REPOSITORY } from '../ports/order.repository.interface.js';

/** Writes that an order left the shop or arrived, and tells the other modules. */
@Injectable()
export class OrderMover {
  constructor(
    @Inject(ORDER_REPOSITORY) private readonly orders: IOrderRepository,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
  ) {}

  /** `order` is locked and has its new status. */
  async save(order: Order, transaction: ITransaction): Promise<void> {
    await this.orders.saveProgress(order, transaction);
    const { id: orderId, status, customerUserId } = order.props;
    const moved = (status === 'SHIPPED' ? orderShippedEvent : orderDeliveredEvent).of({ orderId });
    const completed = order.isCompleted ? [orderCompletedEvent.of({ orderId, customerUserId })] : [];
    await this.events.publish([moved, ...completed], { transaction });
  }
}
