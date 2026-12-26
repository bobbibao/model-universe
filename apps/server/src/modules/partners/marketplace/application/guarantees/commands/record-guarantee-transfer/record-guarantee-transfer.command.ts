import { Command } from '@nestjs/cqrs';
import type { IGuaranteeTransfer } from '../../../../domain/guarantees/guarantee.entity.js';

/** An admin saw on the bank statement that the money of a guarantee arrived or went back. Safe to repeat. */
export class RecordGuaranteeTransferCommand extends Command<void> {
  constructor(
    readonly listingId: number,
    readonly guaranteeId: number,
    readonly transfer: IGuaranteeTransfer,
    /** The admin compared the account that got the money back with the one in the terms. */
    readonly isBankVerified: boolean,
  ) {
    super();
  }
}
