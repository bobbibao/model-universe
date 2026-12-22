import { Inject } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { DomainEventHandler } from '../../../../../common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '../../../../../common/application/events/domain-event.interface.js';
import type { IEventHandler } from '../../../../../common/application/events/event-handler.interface.js';
import { type IInbox, INBOX } from '../../../../../common/application/events/inbox.interface.js';
import { orderCancelledEvent, type OrderCancelledPayload } from '../../../../../events/orders.events.js';
import { CancelPaymentLinksCommand } from '../commands/cancel-payment-links/cancel-payment-links.command.js';

@DomainEventHandler(orderCancelledEvent)
export class CancelPaymentLinksOnOrderCancelledHandler implements IEventHandler<OrderCancelledPayload> {
  constructor(
    @Inject(INBOX) private readonly inbox: IInbox,
    private readonly commandBus: CommandBus,
  ) {}

  async handle({ id, payload }: IDomainEvent<OrderCancelledPayload>): Promise<void> {
    const command = new CancelPaymentLinksCommand({ type: 'order', id: payload.orderId }, payload.reason);
    await this.inbox.once(id, 'payments.cancelPaymentLinks', () => this.commandBus.execute(command));
  }
}
