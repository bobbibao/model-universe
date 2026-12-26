import { Command } from '@nestjs/cqrs';
import type { ICheckoutContact, IContact } from '../../../../domain/accounts/contact.policy.js';

/** What a customer types at checkout, kept before there is an order; answers with the fields that were saved. */
export class SaveCheckoutContactCommand extends Command<readonly (keyof IContact)[]> {
  constructor(
    readonly userId: number,
    readonly contact: ICheckoutContact,
  ) {
    super();
  }
}
