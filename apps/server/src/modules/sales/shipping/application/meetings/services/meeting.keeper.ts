import { Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import { type IOrder, OrdersFacade } from '../../../../orders/index.js';
import { isMeeting, Meeting } from '../../../domain/meetings/meeting.entity.js';

export interface IKeptMeeting {
  /** Locked, like its meeting. */
  readonly order: IOrder;
  readonly meeting: Meeting;
  readonly handoverCode: string | null;
}

/** Reads and saves the visit of an order. Orders keep it, because the customer sees it there. */
@Injectable()
export class MeetingKeeper {
  constructor(private readonly orders: OrdersFacade) {}

  /** `customerUserId` is null for staff; an order of somebody else does not exist for a customer. */
  async lock(orderId: number, customerUserId: number | null, transaction: ITransaction): Promise<IKeptMeeting> {
    const order = (await this.orders.lock([orderId], transaction)).get(orderId);
    if (!order || (customerUserId !== null && order.customerUserId !== customerUserId))
      throw new NotFoundError('The requested record was not found.');
    const delivery = await this.orders.findDelivery(orderId, transaction);
    if (order.fulfillmentMethod !== 'DIRECT_MEETING' || !delivery?.meeting || !isMeeting(delivery.meeting))
      throw new ConflictError('The customer of this order does not collect it.', { reason: 'NOT_A_MEETING' });
    if (order.status !== 'PROCESSING')
      throw new ConflictError('The order is no longer in progress.', { reason: 'ORDER_NOT_PROCESSING' });
    return { order, meeting: Meeting.restore(delivery.meeting), handoverCode: delivery.handoverCode };
  }

  save(orderId: number, { props }: Meeting, transaction: ITransaction): Promise<void> {
    return this.orders.saveMeeting(orderId, { ...props }, transaction);
  }
}
