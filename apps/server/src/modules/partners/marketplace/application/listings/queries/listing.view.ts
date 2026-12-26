import { omit } from '#common/domain/omit.js';
import type { IListingProps, Listing } from '../../../domain/listings/listing.entity.js';
import type { IListingPhoto } from '../../../domain/listings/listing-photo.js';
import type { ISellerLimits, Partner, PartnerStatus } from '../../../domain/partners/partner.entity.js';
import type { IListingEvent } from '../ports/listing.repository.interface.js';
import type { ICustomerContact } from '../../../../../customers/identity/index.js';

/** Who offers it, for the admin who checks the listing: never the private application. */
export interface IListingSeller extends ISellerLimits {
  readonly partnerId: number;
  readonly status: PartnerStatus;
  readonly account: ICustomerContact | null;
}

type VisibleProps = Omit<IListingProps, 'requestKey' | 'requestDigest'>;

export interface IListingView extends VisibleProps {
  readonly photos: readonly IListingPhoto[];
  readonly events: readonly IListingEvent[];
  readonly seller?: IListingSeller;
}

export type IListingSummary = Pick<
  IListingProps,
  | 'id'
  | 'partnerId'
  | 'sku'
  | 'name'
  | 'imageUrl'
  | 'priceVnd'
  | 'stock'
  | 'condition'
  | 'status'
  | 'version'
  | 'dispatchDays'
> & {
  /** For admins, who check many sellers at once. */
  readonly partnerName?: string | null;
};

export const visibleListing = ({ props }: Listing): VisibleProps => omit(props, 'requestKey', 'requestDigest');

export const toListingSummary = ({ props }: Listing): IListingSummary => {
  const { id, partnerId, sku, name, imageUrl, priceVnd, stock, condition, status, version, dispatchDays } = props;
  return { id, partnerId, sku, name, imageUrl, priceVnd, stock, condition, status, version, dispatchDays };
};

export const toListingSeller = (partner: Partner, account: ICustomerContact | null): IListingSeller => ({
  partnerId: partner.props.id,
  status: partner.props.status,
  ...partner.limits,
  account,
});
