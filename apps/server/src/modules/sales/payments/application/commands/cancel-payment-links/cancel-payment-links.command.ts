import { Command } from '@nestjs/cqrs';
import type { IPayableRef } from '../../../domain/payable.js';

/** Nothing may be paid into it any more. Safe to repeat. */
export class CancelPaymentLinksCommand extends Command<void> {
  constructor(
    readonly payable: IPayableRef,
    readonly reason: string,
  ) {
    super();
  }
}
