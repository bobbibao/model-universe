import { Command } from '@nestjs/cqrs';

export interface IPaymentReversal {
  readonly amountVnd: number;
  /** The reference of the reversal on the bank statement, upper-case. */
  readonly externalReference: string;
  readonly reason: string;
}

/** The bank took money of the hold back. */
export class ReversePaymentCommand extends Command<void> {
  constructor(
    readonly holdId: number,
    readonly staffUserId: number,
    readonly reversal: IPaymentReversal,
  ) {
    super();
  }
}
