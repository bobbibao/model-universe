import { Command } from '@nestjs/cqrs';
import type { IRefundView } from '../../queries/refund.view.js';

/**
 * The owner transferred the whole refund in the bank app. It approves the refund too when nobody did. Safe to repeat.
 */
export class ConfirmManualRefundCommand extends Command<IRefundView> {
  constructor(
    readonly refundId: number,
    readonly ownerUserId: number,
    readonly externalReference: string,
    readonly photoIds: readonly number[],
  ) {
    super();
  }
}
