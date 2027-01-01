import { Inject } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { type IInbox, INBOX } from '#common/application/events/inbox.interface.js';
import { DomainError } from '#common/domain/domain.error.js';
import { accountReferredEvent } from '#events/identity.events.js';
import { RedeemReferralCommand } from './redeem-referral.command.js';

type Payload = z.infer<typeof accountReferredEvent.schema>;

@DomainEventHandler(accountReferredEvent)
export class RedeemReferralOnAccountReferredHandler implements IEventHandler<Payload> {
  constructor(
    @Inject(INBOX) private readonly inbox: IInbox,
    private readonly commandBus: CommandBus,
  ) {}

  async handle({ id, occurredAt, payload: { userId, code } }: IDomainEvent<Payload>): Promise<void> {
    await this.inbox.once(id, 'loyalty.redeemReferral', async () => {
      try {
        await this.commandBus.execute(new RedeemReferralCommand(userId, code, occurredAt));
      } catch (error) {
        // The account exists, and the form checked the code before: a refusal now stays one however often it is tried.
        if (!(error instanceof DomainError)) throw error;
      }
    });
  }
}
