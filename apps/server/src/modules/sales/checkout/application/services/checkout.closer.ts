import type { IGivenGift } from '#common/domain/given-gift.js';
import { Inject, Injectable } from '@nestjs/common';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { StockFacade } from '../../../../catalog/inventory/index.js';
import { LoyaltyFacade } from '../../../../customers/loyalty/index.js';
import { GiftsFacade } from '../../../gifts/index.js';
import { PaymentsFacade } from '../../../payments/index.js';
import type { CheckoutSession } from '../../domain/checkout-session.entity.js';
import {
  CHECKOUT_SESSION_REPOSITORY,
  type ICheckoutSessionRepository,
} from '../ports/checkout-session.repository.interface.js';

/** Ends checkouts and gives their stock back, once. */
@Injectable()
export class CheckoutCloser {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(CHECKOUT_SESSION_REPOSITORY) private readonly sessions: ICheckoutSessionRepository,
    private readonly stock: StockFacade,
    private readonly gifts: GiftsFacade,
    private readonly loyalty: LoyaltyFacade,
    private readonly payments: PaymentsFacade,
  ) {}

  /** Of a checkout nobody paid. One that was paid meanwhile stays as it is. */
  async close(id: number, status: 'CANCELLED' | 'EXPIRED', reason: string): Promise<void> {
    await this.payments.cancelLinks({ type: 'checkout_session', id }, reason);
    await this.unitOfWork.run(async (transaction) => {
      const session = await this.sessions.lock(id, transaction);
      if (session?.close(status, reason)) await this.saveEnded(session, transaction);
    });
  }

  /** The caller holds the lock on the checkout and changed its state. */
  async saveEnded(session: CheckoutSession, transaction: ITransaction): Promise<void> {
    const gifts = await this.giveBackHold(session, transaction);
    if (gifts) await this.gifts.giveBack(gifts, transaction);
    await this.sessions.save(session, transaction);
  }

  /** Gives back the goods and the codes and answers with the gifts, for the caller to use or give back; `undefined` when nothing is held. */
  async giveBackHold(session: CheckoutSession, transaction: ITransaction): Promise<readonly IGivenGift[] | undefined> {
    const { id, holdReleasedAt, heldGifts, heldCodes } = session.props;
    await this.stock.giveBack(session.releaseHold(new Date()), { type: 'checkout_session', id }, transaction);
    if (holdReleasedAt !== null) return undefined;
    if (heldCodes) await this.loyalty.release(heldCodes, { type: 'checkout', id }, transaction);
    return heldGifts;
  }
}
