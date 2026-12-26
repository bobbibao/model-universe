import type { Guarantee, IGuaranteeProps } from '../../../domain/guarantees/guarantee.entity.js';
import type { IGuaranteeQuote } from '../../../domain/guarantees/guarantee.policy.js';
import type { IReceivingAccount } from '../../shared/ports/marketplace-options.interface.js';

export interface IGuaranteeView extends IGuaranteeProps {
  /** The seller's money the shop has now. */
  readonly heldVnd: number;
}

/** Where the seller sends the guarantee they accepted. */
interface IGuaranteePayment {
  readonly guaranteeId: number;
  readonly amountVnd: number;
  readonly memo: string;
  /** `null`: the shop sends the account itself. */
  readonly account: IReceivingAccount | null;
}

export interface IListingGuaranteesView {
  readonly listingId: number;
  readonly listingVersion: number;
  /** What the seller would have to leave now; `null` unless the listing is approved and in stock. */
  readonly quote: IGuaranteeQuote | null;
  /** The owner must approve a marketplace policy before anybody can accept a guarantee. */
  readonly isPolicyRequired: boolean;
  readonly guarantees: readonly IGuaranteeView[];
  readonly transfer: IGuaranteePayment | null;
}

export const toGuaranteeView = (guarantee: Guarantee): IGuaranteeView => ({
  ...guarantee.props,
  heldVnd: guarantee.heldVnd,
});
