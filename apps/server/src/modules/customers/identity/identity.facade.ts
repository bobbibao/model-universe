import { Inject, Injectable } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { RemoveExpiredSessionsCommand } from './application/commands/remove-expired-sessions/remove-expired-sessions.command.js';
import {
  ACCOUNT_DIRECTORY,
  type IAccountContact,
  type IAccountDirectory,
} from './application/ports/account-directory.interface.js';
import type { IPurchaseSource } from './application/ports/purchase-source.interface.js';
import { ContactLearner } from './application/services/contact.learner.js';
import { PurchaseRegistry } from './application/services/purchase.registry.js';
import { contactFromOrder, type IOrderContact } from './domain/contact.policy.js';

/** What other modules and the worker may ask of identity. */
@Injectable()
export class IdentityFacade {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly contacts: ContactLearner,
    private readonly purchases: PurchaseRegistry,
    @Inject(ACCOUNT_DIRECTORY) private readonly directory: IAccountDirectory,
  ) {}

  /** The orders module calls this once at startup. */
  registerPurchases(source: IPurchaseSource): void {
    this.purchases.register(source);
  }

  /** In the transaction that adds the order: fills the empty phone and address of its customer. */
  async learnFromOrder(userId: number, order: IOrderContact, transaction: ITransaction): Promise<void> {
    await this.contacts.learn(userId, contactFromOrder(order), transaction);
  }

  /** Where to write to the owner of this account; `null` without one. */
  findEmail(userId: number, transaction?: ITransaction): Promise<string | null> {
    return this.directory.findEmail(userId, transaction);
  }

  /** How staff recognise and reach these people, by account id. */
  contactsOf(userIds: readonly number[], transaction?: ITransaction): Promise<ReadonlyMap<number, IAccountContact>> {
    return this.directory.contactsOf(userIds, transaction);
  }

  /** Where to write to everybody who runs the shop. */
  listAdminEmails(transaction?: ITransaction): Promise<string[]> {
    return this.directory.listAdminEmails(transaction);
  }

  /** The names staff see, by account id; somebody without a name is shown by email address. */
  namesOf(userIds: readonly number[]): Promise<ReadonlyMap<number, string>> {
    return this.directory.namesOf(userIds);
  }

  /** The hourly clean-up. */
  removeExpiredSessions(): Promise<void> {
    return this.commandBus.execute(new RemoveExpiredSessionsCommand());
  }
}
