import { Inject } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import type { z } from 'zod';
import { DomainEventHandler } from '#common/application/events/domain-event-handler.decorator.js';
import type { IDomainEvent } from '#common/application/events/domain-event.interface.js';
import type { IEventHandler } from '#common/application/events/event-handler.interface.js';
import { type IInbox, INBOX } from '#common/application/events/inbox.interface.js';
import { profileCompletedEvent } from '#events/identity.events.js';
import { RewardProfileCommand } from '../commands/reward-profile/reward-profile.command.js';

type Payload = z.infer<typeof profileCompletedEvent.schema>;

@DomainEventHandler(profileCompletedEvent)
export class RewardProfileOnProfileCompletedHandler implements IEventHandler<Payload> {
  constructor(
    @Inject(INBOX) private readonly inbox: IInbox,
    private readonly commandBus: CommandBus,
  ) {}

  async handle({ id, payload }: IDomainEvent<Payload>): Promise<void> {
    const command = new RewardProfileCommand(payload.userId);
    await this.inbox.once(id, 'loyalty.rewardProfile', () => this.commandBus.execute(command));
  }
}
