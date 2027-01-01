import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { orderCancellationRequestedEvent } from '#events/orders.events.js';
import { CUSTOMER_CANCEL_REASONS, statedReason } from '../../../domain/cancellation.policy.js';
import { type IOrderRepository, ORDER_REPOSITORY } from '../../ports/order.repository.interface.js';
import { type IWaybills, WAYBILLS } from '../../ports/waybills.interface.js';
import { OrderCanceller, pickedUp } from '../../services/order.canceller.js';
import { CancelOwnOrderCommand } from './cancel-own-order.command.js';

@CommandHandler(CancelOwnOrderCommand)
export class CancelOwnOrderHandler implements ICommandHandler<CancelOwnOrderCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(ORDER_REPOSITORY) private readonly orders: IOrderRepository,
    @Inject(WAYBILLS) private readonly waybills: IWaybills,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly canceller: OrderCanceller,
  ) {}

  execute({ orderId, customerUserId, stated }: CancelOwnOrderCommand): Promise<void> {
    return this.unitOfWork.run(async (transaction) => {
      const [order] = await this.orders.lock([orderId], transaction);
      if (order?.props.customerUserId !== customerUserId)
        throw new NotFoundError('The requested record was not found.');
      const why = statedReason(stated, CUSTOMER_CANCEL_REASONS);
      order.requireCancellableByCustomer();
      const waybills = await this.waybills.stateOf(orderId, transaction);
      if (waybills === 'picked_up') throw pickedUp();

      const now = new Date();
      if (waybills === 'none' && order.props.prepaidVnd === 0) {
        await this.canceller.cancelLocked(order, { ...why, by: 'customer', at: now }, null, transaction);
        return;
      }
      order.requestCancellation(why, now);
      await this.orders.saveProgress(order, transaction);
      await this.events.publish([orderCancellationRequestedEvent.of({ orderId })], { transaction });
    });
  }
}
