import { Injectable } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { RemoveExpiredSessionsCommand } from './application/commands/remove-expired-sessions/remove-expired-sessions.command.js';
import { ContactLearner } from './application/services/contact.learner.js';
import { contactFromOrder, type IOrderContact } from './domain/contact.policy.js';

/** What other modules and the worker may ask of identity. */
@Injectable()
export class IdentityFacade {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly contacts: ContactLearner,
  ) {}

  /** In the transaction that adds the order: fills the empty phone and address of its customer. */
  async learnFromOrder(userId: number, order: IOrderContact, transaction: ITransaction): Promise<void> {
    await this.contacts.learn(userId, contactFromOrder(order), transaction);
  }

  /** The hourly clean-up. */
  removeExpiredSessions(): Promise<void> {
    return this.commandBus.execute(new RemoveExpiredSessionsCommand());
  }
}
