import { Inject, Injectable } from '@nestjs/common';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import { reservationChangedEvent } from '#events/reservations.events.js';
import { LoyaltyFacade } from '../../../../customers/loyalty/index.js';
import { StockFacade } from '../../../../catalog/inventory/index.js';
import type { Hold } from '../../domain/hold.entity.js';
import { HOLD_REPOSITORY, type IHoldRepository, type INewHoldEvent } from '../ports/hold.repository.interface.js';

/** The entry a change leaves in the history of the hold. */
export type HoldNote = Omit<INewHoldEvent, 'holdId' | 'details'> & Partial<Pick<INewHoldEvent, 'details'>>;

export interface IHoldRef {
  readonly holdId: number;
  /** Set for a customer: someone else's hold looks as if it did not exist. */
  readonly ownerUserId?: number | undefined;
}

/** Changes one locked hold and writes down what happened, all in one transaction. */
@Injectable()
export class HoldChanger {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(HOLD_REPOSITORY) private readonly holds: IHoldRepository,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly stock: StockFacade,
    private readonly loyalty: LoyaltyFacade,
  ) {}

  /** `work` answers `null` when there was nothing to change. */
  change(
    ref: IHoldRef,
    work: (hold: Hold, transaction: ITransaction) => HoldNote | null | Promise<HoldNote | null>,
  ): Promise<void> {
    return this.unitOfWork.run(async (transaction) => {
      const hold = await this.lock(ref, transaction);
      const note = await work(hold, transaction);
      if (note) await this.save(hold, note, transaction);
    });
  }

  async lock({ holdId, ownerUserId }: IHoldRef, transaction: ITransaction): Promise<Hold> {
    const hold = await this.holds.lock(holdId, transaction);
    if (!hold || (ownerUserId !== undefined && hold.props.customerUserId !== ownerUserId))
      throw new NotFoundError('The requested record was not found.');
    return hold;
  }

  async save(hold: Hold, note: HoldNote, transaction: ITransaction): Promise<void> {
    await this.holds.save(hold, transaction);
    await this.write(hold, note, transaction);
  }

  /** Only the entry, and the event of it. */
  async write({ props }: Hold, note: HoldNote, transaction: ITransaction): Promise<void> {
    const { id: reservationId, customerUserId } = props;
    const eventId = await this.holds.addEvent({ details: {}, ...note, holdId: reservationId }, transaction);
    const changed = reservationChangedEvent.of({ reservationId, customerUserId, eventId, action: note.action });
    await this.events.publish([changed], { transaction });
  }

  /** Ends a hold without an order and gives back what it kept, the goods before the voucher. */
  async release(hold: Hold, status: 'cancelled' | 'expired', transaction: ITransaction): Promise<void> {
    const { id, isCouponReserved, couponBudgetVnd } = hold.props;
    const { couponCode } = hold;
    hold.requireNoOrder();
    await this.giveStockBack(hold, transaction);
    if (isCouponReserved) {
      if (couponCode === null)
        throw new ConflictError('The voucher of this hold is not known any more. Settle it by hand.', {
          reason: 'HOLD_COUPON_UNKNOWN',
        });
      const used = { couponCode, voucherDiscountVnd: couponBudgetVnd, freeshipCode: null, shippingDiscountVnd: 0 };
      await this.loyalty.release(used, { type: 'hold', id }, transaction);
    }
    hold.end(status);
  }

  /** Nothing to do for goods that belong to an order: only the order gives those back. */
  async giveStockBack({ props }: Hold, transaction: ITransaction): Promise<void> {
    const { id, productId, quantity, isStockHeld, orderId } = props;
    if (isStockHeld && orderId === null)
      await this.stock.giveBack([{ productId, quantity }], { type: 'reservation', id }, transaction);
  }
}
