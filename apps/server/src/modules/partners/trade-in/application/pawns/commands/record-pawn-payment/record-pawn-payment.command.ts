import { Command } from '@nestjs/cqrs';
import type { PawnPaymentKind } from '../../ports/pawn.repository.interface.js';
import type { IRequestChange } from '../../../shared/services/request-change.interface.js';
import type { IVerifiedTransfer } from '../../../buybacks/commands/settle-buyback/settle-buyback.command.js';

/** `credit_refund` goes through refunds, where a second person approves it. */
export type RecordedPawnPaymentKind = Exclude<PawnPaymentKind, 'credit_refund'>;

/** The loan was paid out, repaid, or interest was prepaid for an extension. Safe to repeat. */
export class RecordPawnPaymentCommand extends Command<void> {
  constructor(
    readonly change: IRequestChange,
    readonly kind: RecordedPawnPaymentKind,
    readonly transfer: IVerifiedTransfer,
  ) {
    super();
  }
}
