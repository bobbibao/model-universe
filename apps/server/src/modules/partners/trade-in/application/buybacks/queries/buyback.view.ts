import { omit } from '#common/domain/omit.js';
import { type Buyback, buybackCode, type IBuybackProps } from '../../../domain/buybacks/buyback.entity.js';
import type { IListingReview, ListingCheck } from '../../../domain/units/listing-qc.js';
import type { IPayout } from '../ports/buyback.repository.interface.js';
import type { ITradeProduct } from '../../../../../catalog/products/index.js';
import type { IEvidenceFile } from '../../shared/ports/evidence.store.interface.js';
import type { IRequestEvent } from '../../shared/ports/request-event.interface.js';
import type { ICustomerContact } from '../../../../../customers/identity/index.js';
import type { IPricedProductSummary, ITransferInstruction } from '../../shared/queries/request.view.js';

export interface IBuybackSummary extends Omit<IBuybackProps, 'requestKey' | 'requestDigest'> {
  /** How people and bank transfers name it. */
  readonly code: string;
}

interface IListingReviewView extends IListingReview {
  readonly failed: readonly ListingCheck[];
}

export interface IBuybackView extends IBuybackSummary {
  readonly events: readonly IRequestEvent[];
  readonly evidence: readonly IEvidenceFile[];
  /** The recordings staff made of the inspection. */
  readonly inspectionEvidence: readonly IEvidenceFile[];
  readonly payout: IPayout | null;
  readonly referenceProduct: IPricedProductSummary | null;
  readonly tradeProduct: (IPricedProductSummary & Pick<ITradeProduct, 'stock'>) | null;
  /** Set while the customer owes the difference of a trade. */
  readonly differenceTransfer: ITransferInstruction | null;
  /** For admins: whom to call and to pay. */
  readonly customer?: ICustomerContact | null;
  /** For admins: the last review before the sale. */
  readonly review?: IListingReviewView | null;
  /** For admins: the product the unit was taken into stock as. */
  readonly listing?: Pick<ITradeProduct, 'id' | 'sku' | 'isArchived' | 'stock'> | null;
}

export const toBuybackSummary = ({ props }: Buyback): IBuybackSummary => ({
  ...omit(props, 'requestKey', 'requestDigest'),
  code: buybackCode(props.id),
});
