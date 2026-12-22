import { Command } from '@nestjs/cqrs';
import type { IPayableRef } from '../../../domain/payable.js';

/** The customer came back from the bank, or staff ask: does payOS have the money? */
export class ReconcilePaymentLinksCommand extends Command<void> {
  constructor(
    readonly payable: IPayableRef,
    /** Set for a customer, who may only ask about their own payment. */
    readonly ownerUserId?: number,
  ) {
    super();
  }
}
