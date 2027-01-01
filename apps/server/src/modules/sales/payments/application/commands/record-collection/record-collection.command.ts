import { Command } from '@nestjs/cqrs';
import type { IVerifiedMoney } from '../record-verified-transfer/record-verified-transfer.command.js';

/** An admin saw the carrier's cash-on-delivery remittance, or the cash of a handover, for a delivered order. */
export class RecordCollectionCommand extends Command<void> {
  constructor(
    readonly orderId: number,
    readonly actorUserId: number,
    readonly money: IVerifiedMoney,
  ) {
    super();
  }
}
