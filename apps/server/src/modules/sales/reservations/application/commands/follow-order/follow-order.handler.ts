import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { OrdersFacade } from '../../../../orders/index.js';
import { HOLD_REPOSITORY, type IHoldRepository } from '../../ports/hold.repository.interface.js';
import { HoldChanger } from '../../services/hold.changer.js';

import { FollowOrderCommand } from './follow-order.command.js';

const NOTES = {
  cancelled: {
    action: 'order_cancelled',
    reason:
      'Unshipped order cancelled; it gave the stock back once. The deposit stays on the order for its refund, not on a new hold.',
  },
  completed: { action: 'completed', reason: 'The linked order was delivered and is paid in full.' },
} as const;

@CommandHandler(FollowOrderCommand)
export class FollowOrderHandler implements ICommandHandler<FollowOrderCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(HOLD_REPOSITORY) private readonly holds: IHoldRepository,
    private readonly changer: HoldChanger,
    private readonly orders: OrdersFacade,
  ) {}

  async execute({ orderId }: FollowOrderCommand): Promise<void> {
    const holdId = await this.holds.findIdByOrder(orderId);
    if (holdId === null) return;
    await this.unitOfWork.run(async (transaction) => {
      // The order first, then its hold: what counts is the order as it is now, not what the event said.
      const order = (await this.orders.lock([orderId], transaction)).get(orderId);
      const isCompleted = order?.status === 'DELIVERED' && order.paymentStatus === 'PAID';
      const status = order?.status === 'CANCELLED' ? 'cancelled' : isCompleted ? 'completed' : null;
      if (status === null) return;
      const hold = await this.changer.lock({ holdId }, transaction);
      if (!hold.followOrder(status)) return;
      const details = { orderId, actor: 'system' };
      const note = { ...NOTES[status], actorUserId: hold.props.customerUserId, details };
      await this.changer.save(hold, note, transaction);
    });
  }
}
