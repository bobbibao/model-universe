import { Query } from '@nestjs/cqrs';
import type { RefundPurpose, RefundStatus } from '../../../domain/refund.entity.js';
import type { IPaidFrom } from '../../../domain/refund-to-source.policy.js';

/** What the person who gets the money may see: no receiving account, no names and no review. */
export interface ICustomerRefund {
  readonly id: number;
  readonly entityId: number;
  readonly status: RefundStatus;
  readonly amountVnd: number;
  readonly createdAt: Date;
  readonly completedAt: Date | null;
  /** The masked account the money goes back to; `null` when the customer named one. */
  readonly paidFrom: Pick<IPaidFrom, 'bankName' | 'maskedAccount'> | null;
  /** The bank refused the transfer, so the shop still owes the money. */
  readonly isPayoutFailed: boolean;
}

export class ListCustomerRefundsQuery extends Query<ICustomerRefund[]> {
  constructor(
    readonly purpose: RefundPurpose,
    readonly entityIds: readonly number[],
  ) {
    super();
  }
}
