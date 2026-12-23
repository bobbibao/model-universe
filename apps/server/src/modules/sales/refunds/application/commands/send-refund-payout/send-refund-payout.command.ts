import { Command } from '@nestjs/cqrs';
import type { IRefundView } from '../../queries/refund.view.js';

/**
 * Pays an approved refund through payOS. Safe to repeat: payOS pays its reference once. When payOS does not answer, the
 * outcome is unknown and the refund stays approved.
 */
export class SendRefundPayoutCommand extends Command<IRefundView> {
  constructor(
    readonly refundId: number,
    /** The version the sender saw. */
    readonly expectedVersion: number,
    /** `null` for the background job, which sends only what the policy approved. */
    readonly actorUserId: number | null,
  ) {
    super();
  }
}
