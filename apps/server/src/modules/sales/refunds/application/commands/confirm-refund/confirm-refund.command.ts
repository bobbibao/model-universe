import { Command } from '@nestjs/cqrs';
import type { IBankPayout, RefundVerifier } from '../../../domain/refund.entity.js';

/**
 * The bank or payOS proved that a refund was paid out; staff cannot say so. Answers whether that is news. Safe to
 * repeat.
 */
export class ConfirmRefundCommand extends Command<boolean> {
  constructor(
    readonly refundId: number,
    readonly payout: IBankPayout,
    readonly verifiedBy: RefundVerifier,
  ) {
    super();
  }
}
