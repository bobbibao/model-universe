import { Query } from '@nestjs/cqrs';
import type { IRefundLeft } from '../../../domain/sale-refund.policy.js';
import type { ISaleRefund } from '../../ports/sale-refund.repository.interface.js';

export interface ISaleRefundsView {
  /** The oldest first. */
  readonly refunds: readonly ISaleRefund[];
  readonly left: IRefundLeft;
}

/** What went back of a delivered order, and how much still can. */
export class ListSaleRefundsQuery extends Query<ISaleRefundsView> {
  constructor(readonly orderId: number) {
    super();
  }
}
