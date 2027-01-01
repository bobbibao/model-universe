import { Command } from '@nestjs/cqrs';
import type { IGuaranteeTransfer } from '../../../../domain/guarantee.entity.js';

/** What the admin checked before the money went back. */
export interface IRefundChecks {
  /** The account that got the money is the one in the terms. */
  readonly isBankVerified: boolean;
  /** No sale, return or complaint about goods that were on sale is open. */
  readonly areObligationsSettled: boolean;
}

/** An admin saw on the bank statement that the money of a guarantee arrived or went back. Safe to repeat. */
export class RecordGuaranteeTransferCommand extends Command<void> {
  constructor(
    readonly listingId: number,
    readonly guaranteeId: number,
    readonly transfer: IGuaranteeTransfer,
    readonly checks: IRefundChecks,
  ) {
    super();
  }
}
