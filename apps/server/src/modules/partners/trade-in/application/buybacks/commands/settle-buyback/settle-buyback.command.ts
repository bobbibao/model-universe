import { Command } from '@nestjs/cqrs';
import type { IRequestChange } from '../../../shared/services/request-change.interface.js';

/** A bank transfer staff saw on the statement. */
export interface IVerifiedTransfer {
  readonly amountVnd: number;
  /** As on the bank statement, upper-case. */
  readonly externalReference: string;
  readonly reason: string;
}

/** The accepted price was paid, or the difference of a trade. The unit is the shop's from now on. */
export class SettleBuybackCommand extends Command<void> {
  constructor(
    readonly change: IRequestChange,
    readonly transfer: IVerifiedTransfer,
  ) {
    super();
  }
}
