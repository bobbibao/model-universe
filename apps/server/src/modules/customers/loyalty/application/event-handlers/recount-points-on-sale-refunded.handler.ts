import { Inject } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { type IInbox, INBOX } from '#common/application/events/inbox.interface.js';
import { saleRefundedEvent } from '#events/returns.events.js';
import { CreditOrderPointsCommand } from '../commands/credit-order-points/credit-order-points.command.js';

type Payload = z.infer<typeof saleRefundedEvent.schema>;

@DomainEventHandler(saleRefundedEvent)
export class RecountPointsOnSaleRefundedHandler implements IEventHandler<Payload> {
  constructor(
    @Inject(INBOX) private readonly inbox: IInbox,
    private readonly commandBus: CommandBus,
  ) {}

  async handle({ id, payload }: IDomainEvent<Payload>): Promise<void> {
    const command = new CreditOrderPointsCommand(payload.orderId, { isRecount: true });
    await this.inbox.once(id, 'loyalty.recountRefundedSale', () => this.commandBus.execute(command));
  }
}
