import { Query } from '@nestjs/cqrs';
import type { IRefundView } from '../../views/refund.view.js';

export interface IRefundPage {
  readonly refunds: readonly IRefundView[];
  /** Ask for older refunds with this id; `null` on the last page. */
  readonly nextBefore: number | null;
}

/** All refunds, the newest first. */
export class ListRefundsQuery extends Query<IRefundPage> {
  constructor(readonly before?: number) {
    super();
  }
}
