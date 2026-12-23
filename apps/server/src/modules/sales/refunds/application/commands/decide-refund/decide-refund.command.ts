import { Command } from '@nestjs/cqrs';
import type { IRefundDecision } from '../../../domain/refund.entity.js';
import type { IRefundView } from '../../queries/refund.view.js';

/** A second person approves or rejects a requested refund. */
export class DecideRefundCommand extends Command<IRefundView> {
  constructor(
    readonly refundId: number,
    readonly decision: IRefundDecision,
  ) {
    super();
  }
}
