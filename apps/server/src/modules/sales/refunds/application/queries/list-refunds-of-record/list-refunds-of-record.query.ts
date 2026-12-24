import { Query } from '@nestjs/cqrs';
import type { RefundPurpose } from '../../../domain/refund.entity.js';
import type { IRefundView } from '../refund.view.js';

/** Every refund of one order, reservation or pawn contract, the newest first. */
export class ListRefundsOfRecordQuery extends Query<IRefundView[]> {
  constructor(
    readonly purpose: RefundPurpose,
    readonly entityId: number,
  ) {
    super();
  }
}
