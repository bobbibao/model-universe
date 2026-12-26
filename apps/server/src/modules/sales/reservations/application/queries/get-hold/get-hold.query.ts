import { Query } from '@nestjs/cqrs';
import type { IHoldPayment } from '../../../domain/hold-ledger.js';
import type { HoldEventView, HoldEvidenceView, HoldRefundView, IAdminHoldView, IHoldMoneyView } from '../hold.view.js';

export interface IHoldDetailView extends IAdminHoldView {
  readonly events: readonly HoldEventView[];
  /** `null` for staff who may not see money. */
  readonly money:
    | (IHoldMoneyView & {
        readonly payments: readonly Omit<IHoldPayment, 'holdId'>[];
        readonly evidence: readonly HoldEvidenceView[];
        readonly refunds: readonly HoldRefundView[];
      })
    | null;
}

/** One hold for the shop. The money is only for an admin: staff see the state and what happened. */
export class GetHoldQuery extends Query<IHoldDetailView> {
  constructor(
    readonly holdId: number,
    readonly canSeeMoney: boolean,
  ) {
    super();
  }
}
