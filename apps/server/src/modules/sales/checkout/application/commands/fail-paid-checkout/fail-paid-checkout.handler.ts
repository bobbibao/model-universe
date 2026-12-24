import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import {
  CHECKOUT_SESSION_REPOSITORY,
  type ICheckoutSessionRepository,
} from '../../ports/checkout-session.repository.interface.js';
import { CheckoutCloser } from '../../services/checkout.closer.js';
import { FailPaidCheckoutCommand } from './fail-paid-checkout.command.js';

@CommandHandler(FailPaidCheckoutCommand)
export class FailPaidCheckoutHandler implements ICommandHandler<FailPaidCheckoutCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(CHECKOUT_SESSION_REPOSITORY) private readonly sessions: ICheckoutSessionRepository,
    private readonly closer: CheckoutCloser,
  ) {}

  async execute({ id, payment }: FailPaidCheckoutCommand): Promise<void> {
    await this.unitOfWork.run(async (transaction) => {
      const session = await this.sessions.lock(id, transaction);
      if (session?.failPaid(payment.amountVnd, payment.externalReference, payment.reason))
        await this.closer.saveEnded(session, transaction);
    });
  }
}
