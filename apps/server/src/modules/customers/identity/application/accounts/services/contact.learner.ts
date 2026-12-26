import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IContact } from '../../../domain/accounts/contact.policy.js';
import { ACCOUNT_REPOSITORY, type IAccountRepository } from '../ports/account.repository.interface.js';

/** Fills the empty phone and address of a customer from what they gave the shop elsewhere. */
@Injectable()
export class ContactLearner {
  constructor(@Inject(ACCOUNT_REPOSITORY) private readonly accounts: IAccountRepository) {}

  /** Answers with the fields it filled. */
  async learn(userId: number, contact: IContact, transaction: ITransaction): Promise<readonly (keyof IContact)[]> {
    const account = await this.accounts.lockById(userId, transaction);
    const filled = account?.fillContact(contact) ?? [];
    if (account && filled.length > 0) await this.accounts.save(account, transaction);
    return filled;
  }
}
