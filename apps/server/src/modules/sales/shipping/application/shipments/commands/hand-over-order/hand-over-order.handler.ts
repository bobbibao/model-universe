import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';
import { orderHandedOverEvent } from '#events/shipping.events.js';
import { OrdersFacade } from '../../../../../orders/index.js';
import { paymentMemo, PaymentsFacade } from '../../../../../payments/index.js';
import { MeetingKeeper } from '../../../meetings/services/meeting.keeper.js';
import { HandOverOrderCommand, type IHandover } from './hand-over-order.command.js';

@CommandHandler(HandOverOrderCommand)
export class HandOverOrderHandler implements ICommandHandler<HandOverOrderCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly keeper: MeetingKeeper,
    private readonly orders: OrdersFacade,
    private readonly payments: PaymentsFacade,
  ) {}

  /** The goods, the money and the visit are written together or not at all. */
  execute({ orderId, handover, staffUserId }: HandOverOrderCommand): Promise<void> {
    const { paymentMethod, note } = handover;
    const externalReference = referenceOf(orderId, handover);
    return this.unitOfWork.run(async (transaction) => {
      // Payments lock the reference before the order, everywhere.
      if (externalReference !== null) await this.payments.lockReference(externalReference, transaction);
      const { order, meeting, handoverCode } = await this.keeper.lock(orderId, null, transaction);
      meeting.requireConfirmed();
      if (handoverCode === null || handover.handoverCode !== handoverCode)
        throw new ConflictError('The code does not belong to this order.', { reason: 'HANDOVER_CODE' });
      const balanceVnd = order.totalVnd - order.prepaidVnd;
      // Also when nothing is left to pay: the customer may have paid by QR while staff counted cash.
      if ((handover.amountVnd ?? 0) !== balanceVnd)
        throw new ConflictError(`Verify receipt of exactly the remaining ${balanceVnd} VND.`, {
          reason: 'BALANCE_REQUIRED',
        });
      if (balanceVnd > 0 && externalReference === null)
        throw new InvalidRequestError('Enter the bank reference of the transfer.', { reason: 'REFERENCE_REQUIRED' });

      await this.orders.moveOn(orderId, 'SHIPPED', staffUserId, transaction);
      await this.orders.moveOn(orderId, 'DELIVERED', staffUserId, transaction);
      if (balanceVnd > 0 && externalReference !== null) {
        const reason = `${note ?? 'In-person handover'} (${paymentMethod})`;
        const money = { amountVnd: balanceVnd, externalReference, reason };
        await this.payments.recordCollection(orderId, money, staffUserId, transaction);
      }
      meeting.complete({ balanceVnd, paymentMethod }, staffUserId, new Date());
      await this.keeper.save(orderId, meeting, transaction);
      const event = orderHandedOverEvent.of({ orderId, balanceVnd, paymentMethod });
      await this.events.publish([event], { transaction });
    });
  }
}

/** Cash is booked once per order. */
const referenceOf = (orderId: number, { paymentMethod, externalReference }: IHandover): string | null =>
  paymentMethod === 'cash' ? `CASH-${paymentMemo({ type: 'order', id: orderId })}-HANDOVER` : externalReference;
