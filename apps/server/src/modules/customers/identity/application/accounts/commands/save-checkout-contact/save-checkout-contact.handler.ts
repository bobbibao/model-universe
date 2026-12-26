import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { contactFromCheckout, type IContact } from '../../../../domain/accounts/contact.policy.js';
import { ContactLearner } from '../../services/contact.learner.js';
import { SaveCheckoutContactCommand } from './save-checkout-contact.command.js';

@CommandHandler(SaveCheckoutContactCommand)
export class SaveCheckoutContactHandler implements ICommandHandler<SaveCheckoutContactCommand> {
  constructor(
    private readonly contacts: ContactLearner,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  execute({ userId, contact }: SaveCheckoutContactCommand): Promise<readonly (keyof IContact)[]> {
    return this.unitOfWork.run((transaction) => this.contacts.learn(userId, contactFromCheckout(contact), transaction));
  }
}
