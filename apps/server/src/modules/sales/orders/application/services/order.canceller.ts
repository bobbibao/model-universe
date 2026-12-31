import { Inject, Injectable } from '@nestjs/common';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import { orderCancelledEvent } from '#events/orders.events.js';
import { StockFacade } from '../../../../catalog/inventory/index.js';
import { LoyaltyFacade } from '../../../../customers/loyalty/index.js';
import { GiftsFacade } from '../../../gifts/index.js';
import type { ICancellation, IStatedReason } from '../../domain/cancellation.policy.js';
import type { Order } from '../../domain/order.entity.js';
import { type IOrderRepository, ORDER_REPOSITORY } from '../ports/order.repository.interface.js';
import { type IWaybills, WAYBILLS } from '../ports/waybills.interface.js';

export interface ICancelInstruction extends IStatedReason {
  readonly by: 'staff' | 'system';
  /** Who decided; `null` for the system. */
  readonly staffUserId: number | null;
  /** What the carrier is told. */
  readonly carrierReason: string;
}

/** Cancels an order whoever wants it: the carrier first, then stock, order and event in one transaction. */
@Injectable()
export class OrderCanceller {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(ORDER_REPOSITORY) private readonly orders: IOrderRepository,
    @Inject(WAYBILLS) private readonly waybills: IWaybills,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly stock: StockFacade,
    private readonly loyalty: LoyaltyFacade,
    private readonly gifts: GiftsFacade,
  ) {}

  /** The system cancels unpaid orders only: `requireUnpaid`. */
  async cancel(orderId: number, instruction: ICancelInstruction, requireUnpaid = false): Promise<void> {
    const { reason, note, by, staffUserId, carrierReason } = instruction;
    const check = (order: Order | null | undefined): Order => {
      if (!order) throw new NotFoundError('The requested record was not found.');
      order.requireCancellable();
      if (requireUnpaid && order.props.prepaidVnd > 0)
        throw new ConflictError('The order was paid meanwhile.', { reason: 'ORDER_PAID' });
      return order;
    };
    // Before the carrier is told anything.
    check(await this.orders.find(orderId));
    const waybills = await this.waybills.stateOf(orderId);
    if (waybills === 'picked_up') throw pickedUp();
    if (waybills === 'at_shop') await this.waybills.cancelAll(orderId, carrierReason);

    await this.unitOfWork.run(async (transaction) => {
      const [locked] = await this.orders.lock([orderId], transaction);
      const order = check(locked);
      if ((await this.waybills.stateOf(orderId, transaction)) !== 'none')
        throw new ConflictError('The order has a new waybill. Try again.', {
          reason: 'WAYBILL_EXISTS',
          isRetryable: true,
        });
      await this.cancelLocked(order, { reason, note, by, at: new Date() }, staffUserId, transaction);
    });
  }

  /** The caller holds the lock on the order and made sure that no waybill exists. */
  async cancelLocked(
    order: Order,
    cancellation: ICancellation,
    decidedByUserId: number | null,
    transaction: ITransaction,
  ): Promise<void> {
    order.cancel(cancellation, decidedByUserId);
    const { id: orderId, lines, gifts } = order.props;
    if (lines.length > 0) {
      await this.stock.giveBack(lines, { type: 'order', id: orderId }, transaction);
      await this.stock.undoSold(lines, transaction);
    }
    // After the products, in the order in which placing an order locks them.
    await this.loyalty.release(order.props, { type: 'order', id: orderId }, transaction);
    await this.gifts.giveBack(gifts, transaction);
    await this.orders.saveProgress(order, transaction);
    const { reason, by: cancelledBy } = cancellation;
    await this.events.publish([orderCancelledEvent.of({ orderId, reason, cancelledBy })], { transaction });
  }
}

export const pickedUp = (): ConflictError =>
  new ConflictError('The carrier has the parcel already: the order cannot be cancelled now.', {
    reason: 'ORDER_IN_TRANSIT',
  });
