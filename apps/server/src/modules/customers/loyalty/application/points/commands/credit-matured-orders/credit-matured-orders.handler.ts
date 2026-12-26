import { Inject, Logger } from '@nestjs/common';
import { CommandBus, CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { pointsCutoff, returnControlDays } from '../../../../domain/points/order-points.policy.js';
import { type IPurchaseRecords, PURCHASE_RECORDS } from '../../ports/purchase-records.interface.js';
import { CreditOrderPointsCommand } from '../credit-order-points/credit-order-points.command.js';
import { CreditMaturedOrdersCommand } from './credit-matured-orders.command.js';

const BATCH_SIZE = 200;

@CommandHandler(CreditMaturedOrdersCommand)
export class CreditMaturedOrdersHandler implements ICommandHandler<CreditMaturedOrdersCommand> {
  private readonly logger = new Logger(CreditMaturedOrdersHandler.name);

  constructor(
    @Inject(PURCHASE_RECORDS) private readonly purchases: IPurchaseRecords,
    private readonly commandBus: CommandBus,
  ) {}

  async execute(): Promise<void> {
    const policy = await this.purchases.findPointsPolicy();
    if (!policy) return;
    const cutoff = pointsCutoff(returnControlDays(policy.settings), new Date());
    for (const orderId of await this.purchases.listWithoutPoints(policy.firstApprovedAt, cutoff, BATCH_SIZE)) {
      try {
        await this.commandBus.execute(new CreditOrderPointsCommand(orderId));
      } catch (error) {
        // The others still get their points; the next run tries this one again.
        this.logger.error('The points of an order could not be credited.', { orderId }, error);
      }
    }
  }
}
