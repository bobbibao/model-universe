import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { STAFF_CANCEL_REASONS, statedReason } from '../../../domain/cancellation.policy.js';
import { OrderCanceller } from '../../services/order.canceller.js';
import { CancelOrderCommand } from './cancel-order.command.js';

@CommandHandler(CancelOrderCommand)
export class CancelOrderHandler implements ICommandHandler<CancelOrderCommand> {
  constructor(private readonly canceller: OrderCanceller) {}

  async execute({ orderId, staffUserId, stated }: CancelOrderCommand): Promise<void> {
    const { reason, note } = statedReason(stated, STAFF_CANCEL_REASONS);
    const carrierReason = `Shop hủy đơn${note === null ? '' : `: ${note}`}`;
    await this.canceller.cancel(orderId, { reason, note, by: 'staff', staffUserId, carrierReason });
  }
}
