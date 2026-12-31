import { Inject, Injectable } from '@nestjs/common';
import type { IPublicAuthor } from './domain/public-author.policy.js';
import { ConfigService } from '@nestjs/config';
import { CommandBus } from '@nestjs/cqrs';
import type { IActor } from '#platform/auth/actor.interface.js';
import type { Env } from '#platform/config/env.schema.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { RemoveExpiredSessionsCommand } from './application/sessions/commands/remove-expired-sessions/remove-expired-sessions.command.js';
import {
  ACCOUNT_DIRECTORY,
  type IAccountContact,
  type IAccountDirectory,
} from './application/accounts/account-directory.interface.js';
import type { IPurchaseSource } from './application/accounts/purchase-source.interface.js';
import { ContactLearner } from './application/accounts/contact.learner.js';
import { SecondFactorVerifier } from './application/second-factor/second-factor.verifier.js';
import { PurchaseRegistry } from './application/accounts/purchase.registry.js';
import type { IAccountProps } from './domain/account.entity.js';
import type { SessionAudience } from './domain/session.policy.js';
import { backOfficeActor } from './presentation/back-office.actor.js';
import { contactFromOrder, type IOrderContact } from './domain/contact.policy.js';

const ACTIVE_CUSTOMERS = { roles: ['USER'], isActive: true } as const;
const CUSTOMER_MATCHES = 10;

interface ICustomerMatch extends Pick<IAccountContact, 'name' | 'email' | 'phone'> {
  readonly id: number;
}

/** Who staff call about a request. */
export interface ICustomerContact {
  readonly id: number;
  readonly name: string;
  readonly email: string;
  readonly phone: string | null;
}

export type ICustomerName = Pick<IAccountProps, 'id' | 'email' | 'firstName' | 'lastName'>;

interface IStaffAccount extends IAccountProps {
  readonly isGoogleLinked: boolean;
}

/** What other modules and the worker may ask of identity. */
@Injectable()
export class IdentityFacade {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly contacts: ContactLearner,
    private readonly purchases: PurchaseRegistry,
    private readonly secondFactors: SecondFactorVerifier,
    private readonly config: ConfigService<Env, true>,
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

  /** Which code of a member this person typed while signing up; it can name nobody. */
  findSignUpCode(userId: number): Promise<string | null> {
    return this.directory.findSignUpCode(userId);
  }

  /** Whose email address has this in it, to find what belongs to them. */
  listIdsByEmail(part: string): Promise<number[]> {
    return this.directory.listIdsByEmail(part);
  }

  /** How staff recognise and reach these people, by account id. */
  contactsOf(userIds: readonly number[], transaction?: ITransaction): Promise<ReadonlyMap<number, IAccountContact>> {
    return this.directory.contactsOf(userIds, transaction);
  }

  /** One of them, for the page of a request; `null` without an account. */
  async findContact(userId: number): Promise<ICustomerContact | null> {
    const contact = (await this.contactsOf([userId])).get(userId);
    return contact ? { id: userId, name: contact.name, email: contact.email, phone: contact.phone } : null;
  }

  /** The same with the parts of their names, for a list. */
  async listNames(userIds: readonly number[]): Promise<ICustomerName[]> {
    const ids = [...new Set(userIds)];
    if (ids.length === 0) return [];
    const page = { sort: 'id', direction: 'asc', page: 1, perPage: ids.length } as const;
    const { items } = await this.directory.search({ ids }, page);
    return items.map(({ props: { id, email, firstName, lastName } }) => ({ id, email, firstName, lastName }));
  }

  /** Where to write to everybody who runs the shop. */
  listAdminEmails(transaction?: ITransaction): Promise<string[]> {
    return this.directory.listAdminEmails(transaction);
  }

  /**
   * For access that a person gave to somebody else: it is worth something only while this is the number it was given
   * with. A new password, role or authenticator app raises it. `null`: no active account, or for `admin` no admin.
   */
  findSessionVersion(userId: number, audience: SessionAudience): Promise<number | null> {
    return this.directory.findSessionVersion(userId, audience);
  }

  /** Uses up a code of the authenticator app of this person; refused when it is wrong, and after too many of them. */
  useSecondFactor(userId: number, code: string): Promise<void> {
    return this.secondFactors.verify(userId, code);
  }

  /**
   * For access that a person gave to somebody else: who they are now at the shop or at the admin site, or `null` when
   * they are nobody there any more. Like for the sessions, an admin is a customer at the shop.
   */
  async findActor(userId: number, audience: SessionAudience): Promise<IActor | null> {
    if (audience === 'shop')
      return (await this.directory.findSessionVersion(userId, audience)) === null ? null : { userId, role: 'USER' };
    const page = { sort: 'id', direction: 'asc', page: 1, perPage: 1 } as const;
    const { items } = await this.directory.search({ ids: [userId], roles: ['ADMIN'], isActive: true }, page);
    const account = items[0];
    return account ? backOfficeActor(account, this.config.get('ADMIN_EMAIL', { infer: true })) : null;
  }

  /** How everybody may see these people, by account id; an unknown id is missing. */
  publicAuthorsOf(userIds: readonly number[]): Promise<ReadonlyMap<number, IPublicAuthor>> {
    return this.directory.publicAuthorsOf(userIds);
  }

  /** The names staff see, by account id; somebody without a name is shown by email address. */
  namesOf(userIds: readonly number[]): Promise<ReadonlyMap<number, string>> {
    return this.directory.namesOf(userIds);
  }

  /** Active customers with this in their email address, phone or name, the oldest account first; at most ten. */
  async findCustomers(search: string): Promise<ICustomerMatch[]> {
    const page = { sort: 'id', direction: 'asc', page: 1, perPage: CUSTOMER_MATCHES } as const;
    const { items } = await this.directory.search({ ...ACTIVE_CUSTOMERS, search }, page);
    return items.map(({ props: { id, firstName, lastName, email, phone } }) => ({
      id,
      name: `${lastName} ${firstName}`.trim() || email,
      email,
      phone,
    }));
  }

  /** An account as staff see it; `null` without one. */
  async findAccount(userId: number): Promise<IStaffAccount | null> {
    const page = { sort: 'id', direction: 'asc', page: 1, perPage: 1 } as const;
    const [found, isGoogleLinked] = await Promise.all([
      this.directory.search({ ids: [userId] }, page),
      this.directory.isGoogleLinked(userId),
    ]);
    const account = found.items[0];
    return account ? { ...account.props, isGoogleLinked } : null;
  }

  /** Whether this account is a customer who may still buy. */
  async isActiveCustomer(userId: number): Promise<boolean> {
    return (await this.directory.count({ ...ACTIVE_CUSTOMERS, ids: [userId] })) > 0;
  }

  /** The hourly clean-up. */
  removeExpiredSessions(): Promise<void> {
    return this.commandBus.execute(new RemoveExpiredSessionsCommand());
  }
}
