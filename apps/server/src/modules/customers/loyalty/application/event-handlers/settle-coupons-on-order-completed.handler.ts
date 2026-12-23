import { Inject } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { type IInbox, INBOX } from '#common/application/events/inbox.interface.js';
import { orderCompletedEvent } from '#events/orders.events.js';
import { SettleOrderCouponsCommand } from '../commands/settle-order-coupons/settle-order-coupons.command.js';

type OrderCompletedPayload = z.infer<typeof orderCompletedEvent.schema>;

@DomainEventHandler(orderCompletedEvent)
export class SettleCouponsOnOrderCompletedHandler implements IEventHandler<OrderCompletedPayload> {
  constructor(
    @Inject(INBOX) private readonly inbox: IInbox,
    private readonly commandBus: CommandBus,
  ) {}

  async handle({ id, payload }: IDomainEvent<OrderCompletedPayload>): Promise<void> {
    const command = new SettleOrderCouponsCommand(payload.orderId);
    await this.inbox.once(id, 'loyalty.settleOrderCoupons', () => this.commandBus.execute(command));
  }
}
