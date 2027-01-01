import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { type IOrderRepository, ORDER_REPOSITORY } from '../../ports/order.repository.interface.js';
import { OrderMover } from '../../services/order.mover.js';
import { ChangeOrderStatusCommand } from './change-order-status.command.js';

@CommandHandler(ChangeOrderStatusCommand)
export class ChangeOrderStatusHandler implements ICommandHandler<ChangeOrderStatusCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(ORDER_REPOSITORY) private readonly orders: IOrderRepository,
    private readonly mover: OrderMover,
  ) {}

  execute({ orderId, status, staffUserId }: ChangeOrderStatusCommand): Promise<void> {
    return this.unitOfWork.run(async (transaction) => {
      const [order] = await this.orders.lock([orderId], transaction);
      if (!order) throw new NotFoundError('The requested record was not found.');
      order.moveOnByHand(status, staffUserId, new Date());
      await this.mover.save(order, transaction);
    });
  }
}
