import { Query } from '@nestjs/cqrs';
import type { IPayableRef } from '../../../domain/payable.js';
import type { IPaymentLinkView } from '../../views/payment-link.view.js';

export interface IPaymentStatusView {
  readonly onlinePayment: boolean;
  readonly paid: boolean;
  readonly prepaidVnd: number;
  readonly upfrontDueVnd: number;
  readonly paymentDueAt: Date;
  /** The QR that can still be paid; looking at an order never creates one. */
  readonly link: IPaymentLinkView | null;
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
