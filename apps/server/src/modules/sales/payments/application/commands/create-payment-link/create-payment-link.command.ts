import { Command } from '@nestjs/cqrs';
import type { IPayableRef, Locale } from '../../../domain/payable.js';
import type { IPaymentLinkView } from '../../queries/payment-link.view.js';

/** The customer opens the QR for the upfront amount; an open one for the same amount is shown again. */
export class CreatePaymentLinkCommand extends Command<IPaymentLinkView> {
  constructor(
    readonly payable: IPayableRef,
    readonly ownerUserId: number,
    readonly locale: Locale,
    /** For a payable that takes any part of what is left; without it, the QR is for the upfront amount. */
    readonly chosenVnd?: number,
  ) {
    super();
  }
}
