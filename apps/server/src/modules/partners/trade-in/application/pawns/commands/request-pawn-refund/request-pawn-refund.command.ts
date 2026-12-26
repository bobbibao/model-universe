import { Command } from '@nestjs/cqrs';
import type { IRefundRequest, IRefundView } from '../../../../../../sales/refunds/index.js';

export type PawnRefundRequest = IRefundRequest & {
  readonly purpose: 'pawn_credit_refund' | 'pawn_disposal_surplus';
};

/** Asks refunds to give back prepaid interest nobody used, or the surplus of a disposal. */
export class RequestPawnRefundCommand extends Command<IRefundView> {
  constructor(
    readonly request: PawnRefundRequest,
    /** Set for a customer, who may only ask for their own money. */
    readonly ownerUserId?: number,
  ) {
    super();
  }
}
