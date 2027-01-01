import { Inject, Logger } from '@nestjs/common';
import { CommandBus, CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IPayoutGateway, PAYOUT_GATEWAY } from '../../ports/payout-gateway.interface.js';
import { type IRefundRepository, REFUND_REPOSITORY } from '../../ports/refund.repository.interface.js';
import { CheckRefundPayoutCommand } from '../check-refund-payout/check-refund-payout.command.js';
import { CheckAllPayoutsCommand } from './check-all-payouts.command.js';

const BATCH_SIZE = 100;

@CommandHandler(CheckAllPayoutsCommand)
export class CheckAllPayoutsHandler implements ICommandHandler<CheckAllPayoutsCommand> {
  private readonly logger = new Logger(CheckAllPayoutsHandler.name);

  constructor(
    @Inject(PAYOUT_GATEWAY) private readonly gateway: IPayoutGateway,
    @Inject(REFUND_REPOSITORY) private readonly refunds: IRefundRepository,
    private readonly commandBus: CommandBus,
  ) {}

  async execute(): Promise<void> {
    if (!this.gateway.isEnabled) return;
    for (const { props } of await this.refunds.listUnconfirmedPayouts(BATCH_SIZE))
      try {
        await this.commandBus.execute(new CheckRefundPayoutCommand(props.id, null));
      } catch (error) {
        // It stays open for the finance desk and for the next run; nothing is sent again here.
        this.logger.warn({ err: error, refundId: props.id }, 'Payout not checked');
      }
  }
}
