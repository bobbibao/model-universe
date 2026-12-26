import { Injectable } from '@nestjs/common';
import { PaymentsFacade } from '../../../../payments/index.js';
import type { CheckoutSession } from '../../../domain/checkout/checkout-session.entity.js';
import { type ICheckoutView, toCheckoutView } from '../queries/checkout.view.js';

@Injectable()
export class CheckoutPresenter {
  constructor(private readonly payments: PaymentsFacade) {}

  /** With the QR while the checkout can be paid. */
  async present(session: CheckoutSession): Promise<ICheckoutView> {
    const { id, status, upfrontDueVnd } = session.props;
    if (status !== 'OPEN') return toCheckoutView(session, { payment: null, underpaid: null });
    return toCheckoutView(session, await this.payments.findCheckoutPayment(id, upfrontDueVnd));
  }
}
