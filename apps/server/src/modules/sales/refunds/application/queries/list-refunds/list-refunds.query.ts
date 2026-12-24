import { Query } from '@nestjs/cqrs';
import type { IRefundView } from '../refund.view.js';

export interface IRefundPage {
  readonly refunds: readonly IRefundView[];
  /** Ask for older refunds with this id; `null` on the last page. */
  readonly nextBefore: number | null;
  /** The owner pays refunds in the bank app and confirms them here. */
  readonly isManual: boolean;
  /** Approved refunds can be paid through payOS. */
  readonly isPayoutEnabled: boolean;
  /** Refunds to the paying account within the owner's limits are sent without a second person. */
  readonly isAutomatic: boolean;
}

/** All refunds, the newest first. */
export class ListRefundsQuery extends Query<IRefundPage> {
  constructor(readonly before?: number) {
    super();
  }
}
