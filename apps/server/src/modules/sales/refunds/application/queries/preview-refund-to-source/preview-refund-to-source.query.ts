import { Query } from '@nestjs/cqrs';
import type { SourceRefundPurpose } from '../../../domain/refund.entity.js';
import type { NoSourceRefundReason } from '../../services/source-refund.planner.js';

interface ISourceAccountView {
  readonly bankName: string | null;
  readonly maskedAccount: string;
  readonly accountName: string | null;
}

export interface IRefundToSourcePreview {
  /** What the shop owes now. */
  readonly amountVnd: number;
  /** Why the money cannot go back to the account that paid; `null` when it can. */
  readonly obstacle: NoSourceRefundReason | 'existing_refund' | null;
  readonly account: ISourceAccountView | null;
  /** It is sent at once, without a second person. */
  readonly isAutomatic: boolean;
  readonly perRefundCapVnd: number;
  /** What the policy may still approve today; `null` when there is nothing to send. */
  readonly dailyLeftVnd: number | null;
}

/** What a refund to the paying account would do now. Changes nothing. */
export class PreviewRefundToSourceQuery extends Query<IRefundToSourcePreview> {
  constructor(
    readonly purpose: SourceRefundPurpose,
    readonly entityId: number,
  ) {
    super();
  }
}
