import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { IdentityFacade } from '../../../../customers/identity/index.js';
import type { INewOrder } from '../../../orders/index.js';
import { OrdersFacade } from '../../../orders/index.js';
import type { IAppliedReceipt, IPayableSnapshot, IPayableSource } from '../../../payments/index.js';
import type { IShippingQuote } from '../../../shipping/index.js';
import {
  CHECKOUT_SESSION_REPOSITORY,
  type ICheckoutSessionRepository,
} from '../ports/checkout-session.repository.interface.js';
import { CheckoutCloser } from './checkout.closer.js';
import { OrderMaker } from './order.maker.js';

/** Lets `payments` take the money of a checkout. The order is made in the transaction that records the money. */
@Injectable()
export class CheckoutPayableSource implements IPayableSource {
  readonly type = 'checkout_session';

  constructor(
    @Inject(CHECKOUT_SESSION_REPOSITORY) private readonly sessions: ICheckoutSessionRepository,
    private readonly maker: OrderMaker,
    private readonly closer: CheckoutCloser,
    private readonly orders: OrdersFacade,
    private readonly identity: IdentityFacade,
  ) {}

  async find(id: number, transaction?: ITransaction): Promise<IPayableSnapshot | null> {
    const session = await (transaction ? this.sessions.lock(id, transaction) : this.sessions.find(id));
    if (!session) return null;
    const { customerUserId, totalVnd, upfrontDueVnd, paidVnd, expiresAt, plan } = session.props;
    return {
      ownerUserId: customerUserId,
      totalVnd,
      upfrontDueVnd,
      prepaidVnd: paidVnd,
      isOpen: session.acceptsPayment,
      isCancelled: false,
      cancellationFeeVnd: 0,
      hasWaybill: false,
      awaitsCollection: false,
      paymentDueAt: expiresAt,
      buyer: {
        name: plan.recipient.recipientName,
        phone: plan.recipient.phone,
        email: await this.identity.findEmail(customerUserId, transaction),
      },
    };
  }

  /** A paid checkout is an order; refunds follow the order. */
  listRefundable(): Promise<number[]> {
    return Promise.resolve([]);
  }

  async applyReceipt(id: number, receipt: IAppliedReceipt, transaction: ITransaction): Promise<number> {
    const session = await this.sessions.lock(id, transaction);
    if (!session) throw new NotFoundError('The requested record was not found.');
    const { customerUserId, request, plan, shippingQuote, attribution, hasMarketingConsent, totalVnd, openedAt } =
      session.props;
    // The order takes over what the checkout held. After the countdown it takes what is still there, or nothing.
    // The promised gifts go along even when the shop took them off meanwhile.
    const heldGifts = await this.closer.giveBackHold(session, transaction);
    const isFull = receipt.agreedUpfrontVnd >= totalVnd;
    const orderId = await this.maker.make(
      {
        customerUserId,
        plan,
        heldGifts,
        pricedAt: openedAt,
        shippingQuote: shippingQuote as IShippingQuote | null,
        request: {
          ...request,
          expectedTotalVnd: totalVnd,
          paymentPlan: isFull ? 'full' : 'deposit',
          depositVnd: isFull ? null : receipt.agreedUpfrontVnd,
        },
      },
      {
        attribution: attribution as INewOrder['attribution'],
        hasMarketingConsent,
        // The slash keeps it apart from the keys customers send, which may not contain one.
        checkoutKey: `checkout-session/${id}`,
        checkoutDigest: null,
      },
      transaction,
    );
    await this.orders.receiveUpfront(orderId, receipt.receivedVnd, transaction);
    session.complete(orderId, receipt.amountVnd, receipt.externalReference);
    await this.sessions.save(session, transaction);
    return orderId;
  }
}
