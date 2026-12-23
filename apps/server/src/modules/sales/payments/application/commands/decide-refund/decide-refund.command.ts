import { Command } from '@nestjs/cqrs';
import type { IRefundDecision } from '../../../domain/refund.js';
import type { IRefundView } from '../../views/refund.view.js';

/** A second person approves or rejects a requested refund. */
export class DecideRefundCommand extends Command<IRefundView> {
  constructor(
    readonly refundId: number,
    readonly decision: IRefundDecision,
  ) {
    super();
  }
}
