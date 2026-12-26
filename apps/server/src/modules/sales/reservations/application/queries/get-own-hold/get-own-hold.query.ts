import { Query } from '@nestjs/cqrs';
import type { IHoldPayment } from '../../../domain/hold-ledger.js';
import type { IReceivingAccount } from '../../ports/hold-options.interface.js';
import type { HoldEventView, HoldEvidenceView, HoldRefundView, IHoldMoneyView, IHoldView } from '../hold.view.js';

export interface IOwnHoldView extends IHoldView, IHoldMoneyView {
  readonly payments: readonly Omit<IHoldPayment, 'holdId' | 'metadata' | 'actorUserId'>[];
  readonly events: readonly HoldEventView[];
  readonly evidence: readonly HoldEvidenceView[];
  readonly refunds: readonly HoldRefundView[];
  readonly isOnlinePayment: boolean;
  /** For a bank transfer by hand; the memo ties it to this hold. */
  readonly transfer: { readonly memo: string; readonly account: IReceivingAccount | null };
}

/** Everything the customer may know about their hold; someone else's does not exist. */
export class GetOwnHoldQuery extends Query<IOwnHoldView> {
  constructor(
    readonly holdId: number,
    readonly customerUserId: number,
  ) {
    super();
  }
}
