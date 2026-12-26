import { Inject, Injectable } from '@nestjs/common';
import { NotFoundError } from '#common/domain/errors.js';
import { PaymentsFacade } from '../../../../payments/index.js';
import type { CheckoutSession } from '../../../domain/checkout/checkout-session.entity.js';
import {
  CHECKOUT_SESSION_REPOSITORY,
  type ICheckoutSessionRepository,
} from '../ports/checkout-session.repository.interface.js';
import { CheckoutCloser } from './checkout.closer.js';

/** The page asks every few seconds, in every open tab. */
const CHECK_INTERVAL_MS = 3000;

/** Brings a checkout up to date: is it paid, is its time over? */
@Injectable()
export class CheckoutRefresher {
  constructor(
    @Inject(CHECKOUT_SESSION_REPOSITORY) private readonly sessions: ICheckoutSessionRepository,
    private readonly payments: PaymentsFacade,
    private readonly closer: CheckoutCloser,
  ) {}

  /** The customer's own checkout; somebody else's looks as if it did not exist. */
  async getOwn(id: number, customerUserId: number): Promise<CheckoutSession> {
    const session = await this.sessions.find(id);
    if (session?.props.customerUserId !== customerUserId)
      throw new NotFoundError('The requested record was not found.');
    return this.refresh(session);
  }

  async refresh(session: CheckoutSession): Promise<CheckoutSession> {
    const { id, status } = session.props;
    if (status !== 'OPEN') return session;
    const isMyTurn = await this.sessions.claimCheck(id, new Date(Date.now() - CHECK_INTERVAL_MS));
    if (isMyTurn) await this.payments.reconcile({ type: 'checkout_session', id });
    const current = await this.reload(id);
    if (!current.isOverdue(new Date())) return current;
    await this.closer.close(id, 'EXPIRED', 'Checkout expired');
    return this.reload(id);
  }

  async reload(id: number): Promise<CheckoutSession> {
    const session = await this.sessions.find(id);
    if (!session) throw new NotFoundError('The requested record was not found.');
    return session;
  }
}
