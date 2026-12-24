import { Inject, Injectable } from '@nestjs/common';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { reservationPaidEvent, reservationPaymentUnallocatedEvent } from '#events/reservations.events.js';
import { StockFacade } from '../../../../catalog/inventory/index.js';
import { ProductsFacade } from '../../../../catalog/products/index.js';
import { PaymentsFacade } from '../../../payments/index.js';
import type { Hold } from '../../domain/hold.entity.js';
import { holdDays } from '../../domain/hold-terms.js';
import { canBeHeld } from './holdable.js';
import { HOLD_REPOSITORY, type IHoldRepository } from '../ports/hold.repository.interface.js';
import { HoldChanger } from './hold.changer.js';

export interface IVerifiedTransfer {
  readonly holdId: number;
  readonly amountVnd: number;
  readonly externalReference: string;
  /** Who verified it; `null` for payOS. */
  readonly staffUserId: number | null;
  readonly reason: string;
  /** payOS reported another amount than the QR asked for. */
  readonly isUnexpected: boolean;
  readonly metadata: Readonly<Record<string, unknown>>;
}

/** Writes verified money into the ledger of the hold. The deposit that is large enough takes the goods. */
@Injectable()
export class TransferBooker {
  constructor(
    @Inject(HOLD_REPOSITORY) private readonly holds: IHoldRepository,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly changer: HoldChanger,
    private readonly payments: PaymentsFacade,
    private readonly products: ProductsFacade,
    private readonly stock: StockFacade,
  ) {}

  /**
   * Money that does not fit is kept too, for staff to compare with the bank. `false` when the reference belongs to
   * other money. The caller holds the lock on the reference.
   */
  async book(transfer: IVerifiedTransfer, transaction: ITransaction): Promise<boolean> {
    const { holdId, amountVnd, externalReference, staffUserId, reason, metadata } = transfer;
    const hold = await this.changer.lock({ holdId }, transaction);
    const known = await this.holds.findPayment(externalReference, transaction);
    if (known) {
      const isReceipt = known.kind === 'receipt' || known.kind === 'unallocated_receipt';
      return known.holdId === holdId && known.amountVnd === amountVnd && isReceipt;
    }
    if (await this.payments.isRecorded(externalReference, transaction)) return false;

    const now = new Date();
    const actorUserId = staffUserId ?? hold.props.customerUserId;
    let isAccepted = !transfer.isUnexpected && hold.canTake(amountVnd, now);
    const shouldTakeStock = isAccepted && hold.startsWith(amountVnd);
    if (shouldTakeStock) isAccepted = await this.takeStock(hold, transaction);
    const kind = isAccepted ? 'receipt' : 'unallocated_receipt';
    const entry = { holdId, kind, amountVnd, externalReference, actorUserId, reason, metadata } as const;
    await this.holds.addPayment(entry, transaction);
    if (isAccepted) await this.accept(hold, transfer, shouldTakeStock, actorUserId, now, transaction);
    else await this.setAside(hold, transfer, actorUserId, transaction);
    return true;
  }

  /** The lock on the product decides who gets the last unit. */
  private async takeStock({ props }: Hold, transaction: ITransaction): Promise<boolean> {
    const { id, productId, quantity } = props;
    const item = (await this.products.lockSaleItems([productId], transaction)).get(productId);
    if (!item || !canBeHeld(item) || item.stock < quantity) return false;
    await this.stock.take([{ productId, quantity }], { type: 'reservation', id }, transaction);
    return true;
  }

  private async accept(
    hold: Hold,
    { amountVnd, externalReference, reason }: IVerifiedTransfer,
    isStockTaken: boolean,
    actorUserId: number,
    now: Date,
    transaction: ITransaction,
  ): Promise<void> {
    hold.receive(amountVnd, isStockTaken, now);
    const { id, customerUserId, productName, paidVnd, totalVnd, startedAt, expiresAt, isStockHeld } = hold.props;
    const days = holdDays(totalVnd, paidVnd);
    const details = { amountVnd, externalReference, activatedAt: startedAt, expiresAt, days };
    await this.changer.save(hold, { actorUserId, action: 'payment_confirmed', reason, details }, transaction);
    const paid = reservationPaidEvent.of({
      reservationId: id,
      customerUserId,
      productName,
      amountVnd,
      paidVnd,
      totalVnd,
      isHeld: isStockHeld,
      expiresAt: expiresAt?.toISOString() ?? null,
      externalReference,
    });
    await this.events.publish([paid], { transaction });
  }

  private async setAside(
    hold: Hold,
    { amountVnd, externalReference }: IVerifiedTransfer,
    actorUserId: number,
    transaction: ITransaction,
  ): Promise<void> {
    hold.requireReconciliation();
    const note = {
      actorUserId,
      action: 'unallocated_payment',
      reason: 'Money recorded for reconciliation; hold and inventory were not activated.',
      details: { amountVnd, externalReference },
    };
    await this.changer.save(hold, note, transaction);
    const { id: reservationId, customerUserId } = hold.props;
    const money = { reservationId, customerUserId, amountVnd, externalReference };
    await this.events.publish([reservationPaymentUnallocatedEvent.of(money)], { transaction });
  }
}
