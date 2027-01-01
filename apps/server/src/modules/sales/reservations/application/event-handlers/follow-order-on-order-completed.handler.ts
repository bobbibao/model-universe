import { Inject } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { type IInbox, INBOX } from '#common/application/events/inbox.interface.js';
import { orderCompletedEvent } from '#events/orders.events.js';
import { FollowOrderCommand } from '../commands/follow-order/follow-order.command.js';

interface IPayload {
  readonly orderId: number;
}

@DomainEventHandler(orderCompletedEvent)
export class FollowOrderOnOrderCompletedHandler implements IEventHandler<IPayload> {
  constructor(
    @Inject(INBOX) private readonly inbox: IInbox,
    private readonly commandBus: CommandBus,
  ) {}

  async handle({ id, payload }: IDomainEvent<IPayload>): Promise<void> {
    const command = new FollowOrderCommand(payload.orderId);
    await this.inbox.once(id, 'reservations.followOrder', () => this.commandBus.execute(command));
  }
}
