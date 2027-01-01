import { Command } from '@nestjs/cqrs';
import type { IRefundView } from '../../queries/refund.view.js';

/** Asks payOS what became of the payout of a refund. Never sends money. */
export class CheckRefundPayoutCommand extends Command<IRefundView> {
  constructor(
    readonly refundId: number,
    /** `null` for the background job. */
    readonly actorUserId: number | null,
  ) {
    super();
  }
}
