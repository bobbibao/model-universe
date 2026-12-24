import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { CheckoutCloser } from '../../services/checkout.closer.js';
import { CheckoutRefresher } from '../../services/checkout.refresher.js';
import { CancelCheckoutCommand } from './cancel-checkout.command.js';

@CommandHandler(CancelCheckoutCommand)
export class CancelCheckoutHandler implements ICommandHandler<CancelCheckoutCommand> {
  constructor(
    private readonly refresher: CheckoutRefresher,
    private readonly closer: CheckoutCloser,
  ) {}

  async execute({ id, customerUserId }: CancelCheckoutCommand): Promise<void> {
    const session = await this.refresher.getOwn(id, customerUserId);
    if (session.props.status === 'OPEN') await this.closer.close(id, 'CANCELLED', 'Cancelled by the customer');
  }
}
