import { Query } from '@nestjs/cqrs';
import type { IPrivateFile } from '../../../../../catalog/media/index.js';
import type { IRefundView } from '../../../../refunds/index.js';
import type { IHoldPayment } from '../../../domain/hold-ledger.js';
import type { HoldEventView, IAdminHoldView, IHoldMoneyView } from '../hold.view.js';

export interface IHoldDetailView extends IAdminHoldView {
  readonly events: readonly HoldEventView[];
  /** `null` for staff who may not see money. */
  readonly money:
    | (IHoldMoneyView & {
        readonly payments: readonly IHoldPayment[];
        readonly evidence: readonly Pick<IPrivateFile, 'id' | 'originalName' | 'mimeType' | 'createdAt'>[];
        readonly refunds: readonly Pick<IRefundView, 'id' | 'status' | 'amountVnd' | 'createdAt'>[];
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
