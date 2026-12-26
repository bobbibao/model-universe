import { Query } from '@nestjs/cqrs';
import type { IPayableRef } from '../../../domain/payable.js';
import type { IReceivingAccount } from '../../commands/create-payment-link/payment-options.interface.js';
import type { IPaymentLinkView } from '../payment-link.view.js';

export interface IPaymentStatusView {
  readonly onlinePayment: boolean;
  readonly paid: boolean;
  readonly prepaidVnd: number;
  readonly upfrontDueVnd: number;
  readonly paymentDueAt: Date;
  /** The QR that can still be paid; looking at an order never creates one. */
  readonly link: IPaymentLinkView | null;
  /** Where a customer transfers the money by hand; `null` with online payment, or while the shop has not set it. */
  readonly receivingAccount: IReceivingAccount | null;
}

export class GetPaymentStatusQuery extends Query<IPaymentStatusView> {
  constructor(
    readonly payable: IPayableRef,
    /** Set for a customer, who may only see their own payment. */
    readonly ownerUserId?: number,
  ) {
    super();
  }
}
