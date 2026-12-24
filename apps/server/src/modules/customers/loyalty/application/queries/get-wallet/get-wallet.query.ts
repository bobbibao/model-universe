import { Query } from '@nestjs/cqrs';
import type { IVoucherView } from '../voucher.view.js';

export interface IWalletView {
  readonly ruleVersion: string;
  /** The code of the member among `vouchers`; `null` while the shop has no member offer. */
  readonly memberCode: string | null;
  /** The ones that end first come first. */
  readonly vouchers: readonly IVoucherView[];
}

/** The codes the customer can choose from now: own, saved and public ones. */
export class GetWalletQuery extends Query<IWalletView> {
  constructor(readonly userId: number) {
    super();
  }
}
