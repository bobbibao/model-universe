import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { DomainError } from '#common/domain/domain.error.js';
import { NotFoundError } from '#common/domain/errors.js';
import { orderConfirmedEvent } from '#events/orders.events.js';
import { type IOrderRepository, ORDER_REPOSITORY } from '../../ports/order.repository.interface.js';
import { ConfirmOrdersCommand, type IConfirmedOrders } from './confirm-orders.command.js';

@CommandHandler(ConfirmOrdersCommand)
export class ConfirmOrdersHandler implements ICommandHandler<ConfirmOrdersCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(ORDER_REPOSITORY) private readonly orders: IOrderRepository,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
  ) {}

  async execute({ orderIds, staffUserId }: ConfirmOrdersCommand): Promise<IConfirmedOrders> {
    const confirmed: number[] = [];
    const refused: { id: number; reason: string }[] = [];
    for (const id of new Set(orderIds)) {
      try {
        await this.confirm(id, staffUserId);
        confirmed.push(id);
      } catch (error) {
        if (!(error instanceof DomainError)) throw error;
        refused.push({ id, reason: error.reason ?? 'NOT_FOUND' });
      }
    }
    return { confirmed, refused };
  }

  private confirm(orderId: number, staffUserId: number): Promise<void> {
    return this.unitOfWork.run(async (transaction) => {
      const [order] = await this.orders.lock([orderId], transaction);
      if (!order) throw new NotFoundError('The requested record was not found.');
      if (!order.confirm(staffUserId, new Date())) return;
      await this.orders.saveProgress(order, transaction);
      await this.events.publish([orderConfirmedEvent.of({ orderId })], { transaction });
    });
  }
}
