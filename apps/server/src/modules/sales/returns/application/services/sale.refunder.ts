import { Inject, Injectable } from '@nestjs/common';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';
import { saleRefundedEvent } from '#events/returns.events.js';
import { TradeInFacade } from '../../../../partners/trade-in/index.js';
import type { IOrder } from '../../../orders/index.js';
import { PaymentsFacade } from '../../../payments/index.js';
import type { IReturnLine } from '../../domain/return.entity.js';
import {
  allocateToReturned,
  assertRefundPossible,
  type ILineRefund,
  isSameRefund,
} from '../../domain/sale-refund.policy.js';
import {
  type INewSaleRefund,
  type ISaleRefund,
  type ISaleRefundRepository,
  SALE_REFUND_REPOSITORY,
} from '../ports/sale-refund.repository.interface.js';

/**
 * Books money that staff already sent back for a delivered order. Take the lock on its reference with
 * `PaymentsFacade.lockReference`, then the lock on the order, before every call.
 */
@Injectable()
export class SaleRefunder {
  constructor(
    @Inject(SALE_REFUND_REPOSITORY) private readonly refunds: ISaleRefundRepository,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly payments: PaymentsFacade,
    private readonly tradeIn: TradeInFacade,
  ) {}

  /** The same refund sent twice is booked once. */
  async record(refund: INewSaleRefund, order: IOrder, transaction: ITransaction): Promise<ISaleRefund> {
    const { externalReference, merchandiseVnd, shippingVnd, lineRefunds } = refund;
    const recorded = await this.refunds.findByReference(externalReference, transaction);
    if (recorded?.orderId === order.id && isSameRefund(recorded, refund)) return recorded;
    if (recorded ?? (await this.payments.isRecorded(externalReference, transaction)))
      throw new ConflictError('This transfer is recorded already.', { reason: 'PAYMENT_REFERENCE_REUSED' });
    if (merchandiseVnd > 0 && !lineRefunds && (await this.hasPawnedUnit(order, transaction)))
      throw new InvalidRequestError('Say for which goods the money goes back: one of them came from a pawn.', {
        reason: 'REFUND_NOT_ALLOCATED',
      });
    assertRefundPossible(order, await this.refunds.listOfOrder(order.id, transaction), refund);
    const added = await this.refunds.add(refund, transaction);
    const amountVnd = merchandiseVnd + shippingVnd;
    await this.events.publish([saleRefundedEvent.of({ orderId: order.id, amountVnd })], { transaction });
    return added;
  }

  /** How an agreed refund is divided over the returned goods; `null` when nobody needs to know. */
  async allocate(
    refundVnd: number,
    returned: readonly IReturnLine[],
    order: IOrder,
    transaction: ITransaction,
  ): Promise<ILineRefund[] | null> {
    if (!(await this.hasPawnedUnit(order, transaction))) return null;
    return allocateToReturned(refundVnd, order, returned, await this.refunds.listOfOrder(order.id, transaction));
  }

  private hasPawnedUnit({ lines }: IOrder, transaction: ITransaction): Promise<boolean> {
    return this.tradeIn.hasDisposedUnit(
      lines.map(({ productId }) => productId),
      transaction,
    );
  }
}
