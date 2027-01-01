import { Command } from '@nestjs/cqrs';

export interface IStatementTransfer {
  readonly amountVnd: number;
  /** As on the bank statement, upper-case. */
  readonly externalReference: string;
  /** Where staff keep the proof. */
  readonly bankEvidenceReference: string;
  readonly reason: string;
}

/** Finance saw a transfer for the hold on the bank statement. */
export class RecordTransferCommand extends Command<void> {
  constructor(
    readonly holdId: number,
    readonly staffUserId: number,
    readonly transfer: IStatementTransfer,
  ) {
    super();
  }
}
