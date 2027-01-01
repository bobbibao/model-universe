import { Command } from '@nestjs/cqrs';

/** What staff saw at the counter. */
export interface IHandover {
  /** The six digits the customer shows. */
  readonly handoverCode: string;
  readonly paymentMethod: 'cash' | 'transfer';
  /** The money staff received now; `null` when nothing was left to pay. */
  readonly amountVnd: number | null;
  /** Of a bank transfer. */
  readonly externalReference: string | null;
  readonly note: string | null;
}

/** The customer took the goods and paid what was left. */
export class HandOverOrderCommand extends Command<void> {
  constructor(
    readonly orderId: number,
    readonly handover: IHandover,
    readonly staffUserId: number,
  ) {
    super();
  }
}
