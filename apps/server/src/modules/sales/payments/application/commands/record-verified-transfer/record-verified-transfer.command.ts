import { Command } from '@nestjs/cqrs';
import type { PrepaymentKind } from '../../../domain/receipt.policy.js';

export interface IVerifiedMoney {
  readonly amountVnd: number;
  /** As on the bank statement, upper-case. */
  readonly externalReference: string;
  readonly reason: string;
}

/** An admin saw the customer's upfront transfer, or one more before shipping, on the bank statement. */
export class RecordVerifiedTransferCommand extends Command<void> {
  constructor(
    readonly orderId: number,
    readonly actorUserId: number,
    readonly kind: PrepaymentKind,
    readonly money: IVerifiedMoney,
  ) {
    super();
  }
}
