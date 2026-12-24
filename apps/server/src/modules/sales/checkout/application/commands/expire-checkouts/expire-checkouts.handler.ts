import { Inject, Logger } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import {
  CHECKOUT_SESSION_REPOSITORY,
  type ICheckoutSessionRepository,
} from '../../ports/checkout-session.repository.interface.js';
import { CheckoutRefresher } from '../../services/checkout.refresher.js';
import { ExpireCheckoutsCommand } from './expire-checkouts.command.js';

const BATCH_SIZE = 50;

@CommandHandler(ExpireCheckoutsCommand)
export class ExpireCheckoutsHandler implements ICommandHandler<ExpireCheckoutsCommand> {
  private readonly logger = new Logger(ExpireCheckoutsHandler.name);

  constructor(
    @Inject(CHECKOUT_SESSION_REPOSITORY) private readonly sessions: ICheckoutSessionRepository,
    private readonly refresher: CheckoutRefresher,
  ) {}

  async execute(): Promise<void> {
    for (const id of await this.sessions.listOverdue(new Date(), BATCH_SIZE))
      try {
        await this.refresher.refresh(await this.refresher.reload(id));
      } catch (error) {
        // One checkout must not keep the stock of the others.
        this.logger.warn({ err: error, checkoutSessionId: id }, 'Checkout not expired');
      }
  }
}
